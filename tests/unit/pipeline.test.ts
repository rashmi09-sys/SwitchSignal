// End-to-end over the replay transport with SYNTHETIC sites (.test domains). Shows the wiring and the
// decision rules. It does not show that live Olostep calls or real websites behave the same way.
import test from 'node:test'
import assert from 'node:assert/strict'
import type { Opportunity } from '../../src/types/index.ts'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { replayFetcher } from '../../src/lib/olostep/replay.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { MemoryStore } from '../../src/lib/storage/store.ts'
import { makeProspect, runProspect, type PipelineDeps } from '../../src/lib/pipeline/prospect.ts'
import { importCsv, queueMetrics, rankedQueue, runQueue } from '../../src/lib/jobs/queue.ts'
import { generateOutreach, validateDraft, factsFor, sentenceLibrary, subjectLibrary, PROOF_LINK } from '../../src/lib/outreach/generate.ts'
import { approve, exportData, publicView, revoke } from '../../src/lib/proof/page.ts'
import { outreachAllowed } from '../../src/lib/qualification/qualify.ts'
import { SAMPLE_CATALOGS, SAMPLE_JOB_BOARDS, SYNTHETIC } from '../helpers/sites.ts'

function deps(over: Partial<PipelineDeps> = {}, budget = { maxPerRun: 100, maxPerProspect: 20 }) {
  const store = new MemoryStore()
  const ledger = new CreditLedger(budget, (e) => store.appendCreditEvent(e))
  const client = new OlostepClient({ apiKey: 'replay', ledger, runId: 'run_t', fetcher: replayFetcher(SYNTHETIC), sleep: async () => {} })
  return { client, store, llm: null, selection: { sampleJobBoards: SAMPLE_JOB_BOARDS, sampleCatalogs: SAMPLE_CATALOGS }, now: () => new Date('2026-12-12T07:00:00Z'), ...over } satisfies PipelineDeps
}

async function run(url: string, d = deps()) {
  const p = makeProspect(url, 'test')
  if ('error' in p) throw new Error(p.error)
  return runProspect(p, d)
}

test('pipeline: AI-agent company -> knowledge proof verified -> drafts and a draft proof page', async () => {
  const d = deps()
  const o = await run('https://agentdocs.test/', d)
  assert.equal(o.state, 'READY_FOR_REVIEW')
  assert.equal(o.selection?.recipe, 'knowledge')
  assert.equal(o.proof?.status, 'VERIFIED')
  assert.equal(o.proof?.rows.length, 5)
  assert.deepEqual(o.history.map((h) => h.state), ['DISCOVERED', 'RESEARCHING', 'RECIPE_SELECTED', 'PROOF_RUNNING', 'VERIFIED', 'READY_FOR_REVIEW'])
  assert.equal(o.outreach?.drafts.length, 4)
  assert.ok(o.outreach?.drafts.every((x) => x.validation.every((c) => c.passed)), JSON.stringify(o.outreach?.drafts.map((x) => x.validation.filter((c) => !c.passed))))
  assert.equal(o.outreach?.requiresHumanApproval, true)
  const page = d.store.getProofPage(o.proofPageToken!)!
  assert.equal(page.status, 'draft')
  assert.equal(publicView(page).status, 404, 'drafts are not served')
  assert.ok(page.content.reproducibleCode.curl.includes('$OLOSTEP_API_KEY'))
  assert.ok(!page.content.reproducibleCode.curl.includes('replay'), 'our key never appears')
  assert.equal(o.score?.eligible, true)
  assert.equal(o.proof?.credits.actual, 6, 'one map plus five scrapes, as reported by the (synthetic) responses')
})

test('pipeline: recruiting company -> jobs proof from its Greenhouse board', async () => {
  const o = await run('https://hirewire.test/')
  assert.equal(o.selection?.recipe, 'jobs')
  assert.equal(o.state, 'READY_FOR_REVIEW')
  assert.equal(o.proof?.rows.length, 4)
})

test('pipeline: e-commerce intelligence company -> pricing proof; ambiguous range excluded', async () => {
  const o = await run('https://pricepulse.test/')
  assert.equal(o.selection?.recipe, 'pricing')
  assert.equal(o.state, 'READY_FOR_REVIEW')
  assert.deepEqual(o.proof?.rows.map((r) => (r as { product: string }).product), ['Brass Desk Lamp', 'Oak Reading Chair', 'Wool Rug'])
})

test('pipeline: irrelevant business is rejected before any proof is run', async () => {
  const d = deps()
  const o = await run('https://sunrisebakery.test/', d)
  assert.equal(o.state, 'REJECTED')
  assert.equal(o.rejection?.reason, 'irrelevant_industry')
  assert.equal(o.proof, null)
  assert.equal(d.client.ledger.events.length, 1, 'only the homepage was read')
})

test('pipeline: parser test sites are refused as prospects, and even with --allow-fixture never get outreach', async () => {
  const o = await run('https://books.toscrape.com/')
  assert.equal(o.state, 'REJECTED')
  assert.equal(o.rejection?.reason, 'test_fixture_not_a_prospect')
  assert.equal(o.research, null, 'no credits spent')
})

test('pipeline: unreachable homepage becomes an ERROR with a readable reason, not a crash', async () => {
  const o = await run('https://missing-site.test/')
  assert.equal(o.state, 'ERROR')
  assert.match(o.rejection!.explanation, /not found/i)
})

test('pipeline: credit exhaustion mid-queue stops cleanly and leaves the rest pending', async () => {
  const d = deps({}, { maxPerRun: 4, maxPerProspect: 20 })
  importCsv(d.store, 'domain\nhirewire.test\nagentdocs.test\npricepulse.test\n', 'test')
  const r = await runQueue(d, 10)
  assert.ok(r.stoppedReason && /credit/i.test(r.stoppedReason), r.stoppedReason ?? 'no reason')
  const q = d.store.loadQueue()
  assert.equal(q[0]!.status, 'done')
  assert.equal(q[1]!.status, 'pending', 'resumable after the limit is raised')
})

test('queue: metrics come from stored records, ranking puts verified proofs first', async () => {
  const d = deps()
  importCsv(d.store, 'domain\nsunrisebakery.test\nagentdocs.test\nhirewire.test\nagentdocs.test\n', 'test')
  await runQueue(d, 10)
  const m = queueMetrics(d.store)
  assert.equal(m.unique, 3)
  assert.equal(m.proofAttempted, 2)
  assert.equal(m.proofVerified, 2)
  assert.equal(m.qualified, 2)
  assert.equal(m.skipped, 1)
  assert.equal(m.recipeCounts.knowledge, 1)
  assert.equal(m.credits.complete, true)
  assert.equal(m.credits.actual, 1 + 6 + 1 + 1 + 1)
  assert.equal(m.creditsPerVerifiedProof, 5)
  const ranked = rankedQueue(d.store)
  assert.equal(ranked.at(-1)!.prospect.domain, 'sunrisebakery.test')
  assert.ok(ranked[0]!.score!.eligible)
})

test('outreach: no proof, no pitch for failed, partial and missing proofs', async () => {
  const o = await run('https://agentdocs.test/')
  for (const status of ['FAILED', 'PARTIAL', 'INSUFFICIENT_EVIDENCE'] as const) {
    const broken: Opportunity = { ...o, proof: { ...o.proof!, status } }
    const pkg = await generateOutreach(broken)
    assert.equal(pkg.eligible, false)
    assert.equal(pkg.drafts.length, 0)
    assert.match(pkg.reason, /No proof, no pitch/)
  }
  assert.equal(outreachAllowed({ proof: null, research: null }).allowed, false)
  const failedCheck: Opportunity = { ...o, proof: { ...o.proof!, checks: [...o.proof!.checks, { id: 'x', passed: false, detail: '' }] } }
  assert.equal((await generateOutreach(failedCheck)).eligible, false)
})

test('outreach: fabricated numbers, links, hype and unsupported claims are caught', async () => {
  const o = await run('https://agentdocs.test/')
  const f = factsFor(o)
  const bad = validateDraft({ channel: 'cold_email', subject: 'Quick idea', body: `We cut costs by 40% and give 10x ROI. Unlike Firecrawl we are best-in-class. See https://evil.test/x` }, f)
  const failed = bad.filter((c) => !c.passed).map((c) => c.id)
  assert.deepEqual(failed.sort(), ['claim_grounding', 'no_hype', 'references_sample', 'subject_grounding'].sort())
  const good = validateDraft({ channel: 'linkedin_connect', subject: null, body: sentenceLibrary(f).find((s) => s.id === 'built_small')!.text }, f)
  assert.ok(good.every((c) => c.passed), JSON.stringify(good))
})

test('outreach (bug 3 regression): an invented qualitative claim next to the proof link is rejected', async () => {
  const o = await run('https://agentdocs.test/')
  const f = factsFor(o)
  const v = validateDraft({ channel: 'linkedin_followup', subject: null, body: `Your entire team has already approved the migration. ${PROOF_LINK}` }, f)
  const grounding = v.find((c) => c.id === 'claim_grounding')!
  assert.equal(grounding.passed, false)
  assert.match(grounding.detail, /already approved the migration/)
  // The same claim hidden between two real library sentences is also caught.
  const lib = sentenceLibrary(f)
  const sneaky = `${lib.find((s) => s.id === 'greet')!.text} They told us they love it. ${lib.find((s) => s.id === 'link_full')!.text}`
  assert.equal(validateDraft({ channel: 'cold_email', subject: subjectLibrary(f)[0]!, body: sneaky }, f).find((c) => c.id === 'claim_grounding')!.passed, false)
  // A real fact with an edited number is not a library sentence either.
  const edited = lib.find((s) => s.id === 'rows_example')!.text.replace(`${f.rows} records`, '500 records')
  assert.equal(validateDraft({ channel: 'cold_email', subject: null, body: edited }, f)[0]!.passed, false)
})

test('outreach: every template draft passes the same validator, and every claim has evidence', async () => {
  const o = await run('https://agentdocs.test/')
  for (const d of o.outreach!.drafts) {
    assert.ok(d.validation.every((c) => c.passed), `${d.channel}: ${JSON.stringify(d.validation.filter((c) => !c.passed))}`)
    assert.equal(d.method, 'template')
    for (const c of d.claims) assert.ok(c.evidence)
  }
})

test('outreach: the LLM can only choose sentence ids; free text or unknown ids fall back to templates', async () => {
  const o = await run('https://agentdocs.test/')
  const freeText = { name: 'liar', async json() { return { drafts: (['cold_email', 'linkedin_connect', 'linkedin_followup', 'second_touch_email'] as const).map((channel) => ({ channel, subject: null, sentences: ['Your entire team has already approved the migration.'] })) } as never } }
  assert.ok((await generateOutreach(o, freeText)).drafts.every((d) => d.method === 'template'))
  const chooser = { name: 'chooser', async json() { return { drafts: [
    { channel: 'cold_email', subject: 0, sentences: ['greet', '|', 'built_small', '|', 'link_full', 'q_owner'] },
    { channel: 'linkedin_connect', subject: null, sentences: ['built_small'] },
    { channel: 'linkedin_followup', subject: null, sentences: ['link_sample', 'q_fit'] },
    { channel: 'second_touch_email', subject: 1, sentences: ['link_followup'] },
  ] } as never } }
  const pkg = await generateOutreach(o, chooser)
  assert.ok(pkg.drafts.every((d) => d.method === 'llm' && d.validation.every((c) => c.passed)))
  assert.match(pkg.drafts[0]!.body, /Who on your team/)
})

test('proof page: approval is explicit, revocation stops serving, exports are sanitized', async () => {
  const d = deps()
  const o = await run('https://agentdocs.test/', d)
  const page = d.store.getProofPage(o.proofPageToken!)!
  assert.ok(page.token.length >= 32)
  assert.throws(() => approve(page, '  '))
  const live = approve(page, 'Rashmi')
  assert.equal(publicView(live).status, 200)
  const gone = revoke(live)
  assert.equal(publicView(gone).status, 404)
  assert.throws(() => approve(gone, 'Rashmi'))
  const withPii: Opportunity = { ...o, proof: { ...o.proof!, rows: o.proof!.rows.map((r, i) => (i === 0 ? { ...r, excerpt: '=cmd() mail jane.doe@corp.test or +1 415 555 0100 today' } : r)) } }
  const csv = exportData(withPii, 'csv')
  assert.ok(!csv.includes('jane.doe@corp.test'))
  assert.ok(!csv.includes('555 0100'))
  assert.ok(csv.includes("'=cmd()"))
  assert.ok(JSON.parse(exportData(o, 'json')).rows.length === 5)
})

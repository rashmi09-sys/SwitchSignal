// Phase 2B regression tests on real captures (Olostep connected tool, 2026-12-12), replayed through the code.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { loadFixtures, replayFetcher, type ReplayFixture } from '../../src/lib/olostep/replay.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { MemoryStore } from '../../src/lib/storage/store.ts'
import { makeProspect, runProspect } from '../../src/lib/pipeline/prospect.ts'
import { parseOlostepJson, selectNewestActive } from '../../src/lib/discovery/ycoss.ts'
import { parseIssuePage, runModeAMulti, screenIssue } from '../../src/lib/signals/modeA.ts'
import { failureUrls } from '../../src/lib/signals/github.ts'
import { MODE_A_MANUAL_EXTRAS, MODE_A_SEARCHES } from '../../src/lib/signals/searches.ts'

const NOW = () => new Date('2026-12-12T15:00:00Z')
const client = (fx: ReplayFixture[]) => new OlostepClient({ apiKey: 'replay', ledger: new CreditLedger({ maxPerRun: 500, maxPerProspect: 50 }), runId: 't', fetcher: replayFetcher(fx), sleep: async () => {} })

const ycRows = () => parseOlostepJson(JSON.parse(readFileSync('tests/fixtures/captured/ycoss-ai-assistant-2026-12-12.json', 'utf8')).response.result.markdown_content) as Array<{ name: string; website: string }>

test('yc-oss: 172 real records; the documented rule selects the same five companies every time', () => {
  const rows = ycRows()
  assert.equal(rows.length, 172)
  assert.deepEqual(selectNewestActive(rows as never, 5).map((r) => r.name), ['Sisyphus Labs', 'Opsis', 'Luminary', 'Rezora IO', 'Vexo'])
})

test('Mode B on five real companies: 1 verified with outreach, 2 partial, 2 rejected, every decision explained', async () => {
  const picks = selectNewestActive(ycRows() as never, 5)
  const c = client(loadFixtures('tests/fixtures/captured/modeB'))
  const store = new MemoryStore()
  const results: Record<string, Awaited<ReturnType<typeof runProspect>>> = {}
  for (const [i, r] of picks.entries()) {
    const p = makeProspect(r.website!, `yc-oss ai-assistant rank ${i + 1}`, i + 1, r.name!, NOW())
    if ('error' in p) throw new Error(p.error)
    results[r.name!] = await runProspect(p, { client: c, store, llm: null, selection: { sampleJobBoards: [], sampleCatalogs: [] }, now: NOW })
  }
  const rez = results['Rezora IO']!
  assert.equal(rez.state, 'READY_FOR_REVIEW')
  assert.deepEqual(rez.proof!.rows.map((r) => (r as { title: string }).title), ['Welcome to Rezora IO', 'Quickstart', 'Zapier', 'Campaigns'])
  assert.ok(rez.proof!.sources.every((s) => s.url.startsWith('https://docs.rezora.io')), 'found the docs subdomain the homepage never linked to')
  assert.ok(rez.outreach!.drafts.every((d) => d.validation.every((v) => v.passed)))
  for (const n of ['Sisyphus Labs', 'Luminary']) {
    assert.equal(results[n]!.state, 'PARTIAL', n)
    assert.equal(results[n]!.outreach!.eligible, false)
  }
  assert.match((results['Luminary']!.proof!.rows[0] as { title: string }).title, /^The single OS to run an AI-native startup\.$/)
  for (const n of ['Opsis', 'Vexo']) {
    assert.equal(results[n]!.state, 'REJECTED', n)
    assert.equal(results[n]!.rejection!.reason, 'irrelevant_industry')
    assert.equal(results[n]!.proof, null, 'no credits spent on a sample')
  }
})

test('Mode A across 7 competitors: 161 issues listed, 18 by rule + 6 manual examined, none qualified', async () => {
  const lists = JSON.parse(readFileSync('tests/fixtures/captured/modeA-multi/lists.json', 'utf8')) as ReplayFixture[]
  const fx = [...lists, ...loadFixtures('tests/fixtures/captured/modeA-multi/pages'), ...loadFixtures('tests/fixtures/captured/modeA')]
  const run = await runModeAMulti({ client: client(fx), searches: MODE_A_SEARCHES, maxExamined: 40, extra: MODE_A_MANUAL_EXTRAS, now: NOW })
  assert.equal(run.counts.listed, 161)
  assert.equal(run.counts.screenedOut, 137)
  assert.equal(run.counts.examined, 24)
  assert.equal(run.examined.filter((e) => e.triage?.startsWith('manual')).length, 6)
  assert.equal(run.counts.qualified, 0)
  assert.ok(run.screened.filter((s) => !s.fetched).every((s) => s.reason))
  assert.ok(run.examined.every((e) => e.reasons.length > 0 && !e.outreachAllowed))
  assert.ok(run.examined.every((e) => !e.reasons.some((r) => /Could not read/.test(r))), 'every examined issue was actually read')
  const reasons = run.examined.flatMap((e) => e.reasons)
  assert.ok(reasons.filter((r) => /fix is already in progress/.test(r)).length >= 6)
  assert.ok(reasons.filter((r) => /names no company/.test(r)).length >= 3)
})

test('live issue bodies: the failing page is found, references are not', () => {
  const page = (f: string) => JSON.parse(readFileSync(`tests/fixtures/captured/modeA-multi/pages/${f}`, 'utf8'))
  const jina = page('jina-1273.json')
  assert.deepEqual(failureUrls(parseIssuePage(jina.response.result.markdown_content, jina.url).body), ['http://robota.ua/zapros/developer-remote/ukraine'], 'unwrapped from r.jina.ai')
  const c4ai = page('c4ai-2681.json')
  assert.deepEqual(failureUrls(parseIssuePage(c4ai.response.result.markdown_content, c4ai.url).body), [], 'a promotional "see the audits" link is not a failing page')
  const fc = page('fc-4348.json')
  assert.deepEqual(failureUrls(parseIssuePage(fc.response.result.markdown_content, fc.url).body), ['https://www.researchgate.net/publication/323855082'], 'the truncated "researchgate.net/..." copy is skipped; the full URL elsewhere in the report is used')
})

test('screening: stale, spam, self-hosted and feature requests are skipped with a reason (synthetic titles)', () => {
  const now = new Date('2026-12-12T00:00:00Z')
  const base = { number: 1, url: 'https://github.com/o/r/issues/1', author: 'a', openedAt: null, updatedAt: '2026-12-01T00:00:00.000Z', labels: [] }
  const s = (title: string, updatedAt = base.updatedAt) => screenIssue({ ...base, title, updatedAt }, now)
  assert.deepEqual(s('Scrape returns empty markdown on product pages'), { fetch: true })
  assert.match((s('Scrape returns empty markdown', '2026-05-01T00:00:00.000Z') as { reason: string }).reason, /120 days/)
  assert.match((s('[Feat] me@mail.com') as { reason: string }).reason, /Spam/)
  assert.match((s('[Self-Host] crawl blocked by proxy') as { reason: string }).reason, /Self-hosted/)
  assert.match((s('Feature request: scrape screenshots') as { reason: string }).reason, /Feature request/)
  assert.match((s('Importing the SDK takes 230 ms') as { reason: string }).reason, /Not about getting data/)
})

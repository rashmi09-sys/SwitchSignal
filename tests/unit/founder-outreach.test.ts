// Founder-style outreach: same verified-fact library, stricter style rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { loadFixtures, replayFetcher } from '../../src/lib/olostep/replay.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { MemoryStore } from '../../src/lib/storage/store.ts'
import { makeProspect, runProspect } from '../../src/lib/pipeline/prospect.ts'
import { factsFor, founderVariations, proposedMeeting, validateFounder } from '../../src/lib/outreach/generate.ts'

const DIR = 'tests/fixtures/captured/customerSite'
const ROOT = 'https://www.thegoodhartgroup.com/'
const PINNED = ['https://www.thegoodhartgroup.com/selling-your-home/', 'https://www.thegoodhartgroup.com/buying-a-house-in-dc-alexandria/']
const NOW = () => new Date('2026-12-12T16:05:00Z')

async function rezora() {
  const fx = [...loadFixtures('tests/fixtures/captured/modeB'), ...loadFixtures(DIR)]
  const ledger = new CreditLedger({ maxPerRun: 20, maxPerProspect: 20 })
  const client = new OlostepClient({ apiKey: 'replay', ledger, runId: 't', fetcher: replayFetcher(fx), sleep: async () => {} })
  const p = makeProspect('https://rezora.io', 'yc-oss tag "ai-assistant"', 4, 'Rezora IO', NOW())
  if ('error' in p) throw new Error(p.error)
  return runProspect(p, { client, store: new MemoryStore(), llm: null, selection: { sampleJobBoards: [], sampleCatalogs: [] }, now: NOW, customerSites: { 'real estate': [ROOT, ...PINNED] } })
}

test('Rezora: three subject angles, four styles, five channels, every draft passes', async () => {
  const o = await rezora()
  assert.ok(o.outreach?.eligible)
  const { variations, subjects } = founderVariations(o)
  assert.deepEqual(subjects.map((s) => s.angle), ['result', 'observation', 'business'])
  assert.equal(subjects[0]!.text, 'Five pages. 49 usable sections.')
  assert.equal(subjects[1]!.text, "The question I wouldn't let the agent answer")
  assert.match(subjects[2]!.text, /^Before Rezora IO's next real estate customer goes live$/)
  assert.deepEqual([...new Set(variations.map((v) => v.style))].sort(), ['best_worst', 'direct', 'problem_first', 'proof_first'])
  assert.deepEqual([...new Set(variations.map((v) => v.channel))].sort(), ['cold_email', 'follow_up_1', 'follow_up_2', 'linkedin_connect', 'linkedin_dm'])
  for (const v of variations) {
    const failed = v.validation.filter((c) => !c.passed)
    assert.deepEqual(failed, [], `${v.label}/${v.channel}: ${JSON.stringify(failed)}\n${v.body}`)
  }
  // Benchmark wording: sections, never "49 answers"; no claim that Rezora's own agent was tested.
  const all = variations.map((v) => v.body).join('\n')
  assert.ok(!/49 answers/i.test(all))
  assert.ok(!/your agent (answered|failed|was tested)/i.test(all))
  for (const v of variations.filter((x) => x.channel === 'cold_email')) {
    const words = v.body.split(/\s+/).length
    assert.ok(words >= 45 && words <= 90, `${v.label}: ${words} words`)
    assert.match(v.body, /independent example\. I have not contacted them or tested your product\./)
  }
  const connect = variations.find((v) => v.channel === 'linkedin_connect')!
  assert.ok(connect.body.length <= 300)
})

test('best case / worst case and the meeting suggestion stay hedged and editable', async () => {
  const o = await rezora()
  const { variations } = founderVariations(o)
  const bw = variations.find((v) => v.style === 'best_worst')!
  assert.match(bw.body, /Best case, .*\n\nWorst case, you keep the dataset\./s)
  const direct = variations.find((v) => v.proposedTime)!
  assert.match(direct.body, /Would Tuesday \w+ \d+ at 11:10 AM ET work\?/)
  assert.ok(!/I('| a)m (free|available)|my calendar|checked/i.test(direct.body), 'never implies availability was checked')
  const m = proposedMeeting(new Date('2026-12-13T04:00:00Z'))
  assert.equal(m.iso, '2026-12-15T16:10:00.000Z')
  assert.equal(m.label, 'Tuesday Dec 15 at 11:10 AM ET')
})

test('validator rejects banned openers, generic CTAs, extra questions, invented numbers and missing disclosure', async () => {
  const o = await rezora()
  const f = factsFor(o)
  const good = founderVariations(o).variations.find((v) => v.style === 'proof_first')!
  const fails = (body: string, subject = good.subject) => validateFounder({ channel: 'cold_email', subject, body }, f).filter((c) => !c.passed).map((c) => c.id)
  assert.deepEqual(fails(good.body), [])
  assert.ok(fails(`Hope you're doing well.\n\n${good.body}`).includes('no_hype'))
  assert.ok(fails(good.body.replace(/\n\n[^\n]*\?$/, '\n\nThoughts?')).includes('no_hype'))
  assert.ok(fails(`${good.body}\n\nWhich ${f.customerSite!.vertical} website should I try next?`).includes('one_question'))
  assert.ok(fails(good.body.replace('It refused to guess.', 'It saved your team 40 hours a week.')).includes('claim_grounding'))
  assert.ok(fails(good.body.replace(/\n\nThe real estate business is an independent example\. I have not contacted them or tested your product\./, '')).includes('disclosure'))
  assert.ok(fails(good.body, 'Rezora is losing customers').includes('subject_grounding'))
})

test('generateOutreach carries the founder variations and still never sends', async () => {
  const o = await rezora()
  assert.equal(o.outreach?.requiresHumanApproval, true)
  assert.ok((o.outreach?.variations?.length ?? 0) >= 8)
  assert.equal(o.outreach?.subjects?.length, 3)
})

// Phase 2D: Rezora IO proven on an illustrative customer website (thegoodhartgroup.com, real estate).
// Captured live 2026-12-12 through the Olostep connected tool; replayed here. No network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { loadFixtures, replayFetcher } from '../../src/lib/olostep/replay.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { MemoryStore } from '../../src/lib/storage/store.ts'
import { makeProspect, runProspect } from '../../src/lib/pipeline/prospect.ts'
import { selectArticleUrls } from '../../src/lib/recipes/knowledge.ts'
import { extractSections, plainPage, verifySections } from '../../src/lib/recipes/sections.ts'
import { answer, runAgentDemo } from '../../src/lib/agent/answer.ts'
import { outreachAllowed } from '../../src/lib/qualification/qualify.ts'
import { publicView } from '../../src/lib/proof/page.ts'
import { toOpportunityView, toProofDraftView } from '../../src/lib/api/contracts.ts'
import type { KnowledgeRow, SourceCapture } from '../../src/types/index.ts'

const DIR = 'tests/fixtures/captured/customerSite'
const ROOT = 'https://www.thegoodhartgroup.com/'
const PINNED = ['https://www.thegoodhartgroup.com/selling-your-home/', 'https://www.thegoodhartgroup.com/buying-a-house-in-dc-alexandria/']
const NOW = () => new Date('2026-12-12T16:05:00Z')

function captures(): SourceCapture[] {
  return loadFixtures(DIR)
    .filter((f) => f.endpoint === 'scrapes')
    .map((f) => ({ url: f.url, capturedAt: '2026-12-12T16:03:00Z', via: 'replay_fixture' as const, requestId: null, markdown: (f.response as { result: { markdown_content: string } }).result.markdown_content, html: null, statusCode: 200 }))
}

async function runRezora(extra: Record<string, unknown> = {}) {
  const fx = [...loadFixtures('tests/fixtures/captured/modeB'), ...loadFixtures(DIR)]
  const ledger = new CreditLedger({ maxPerRun: 20, maxPerProspect: 20 })
  const client = new OlostepClient({ apiKey: 'replay', ledger, runId: 't', fetcher: replayFetcher(fx), sleep: async () => {} })
  const p = makeProspect('https://rezora.io', 'yc-oss tag "ai-assistant"', 4, 'Rezora IO', NOW())
  if ('error' in p) throw new Error(p.error)
  const store = new MemoryStore()
  const o = await runProspect(p, { client, store, llm: null, selection: { sampleJobBoards: [], sampleCatalogs: [] }, now: NOW, customerSites: { 'real estate': [ROOT, ...PINNED] }, ...extra })
  return { o, store }
}

test('customer-site page selection on the real 2,439-URL map: fact pages, never listings or blog guides', () => {
  const map = JSON.parse(readFileSync(`${DIR}/map-thegoodhartgroup.com.json`, 'utf8')).response.urls as string[]
  assert.equal(map.length, 2439)
  const picked = selectArticleUrls(ROOT, map, 5, 'customer_site')
  assert.deepEqual(picked.slice(0, 3), ['https://www.thegoodhartgroup.com/contact-us', 'https://www.thegoodhartgroup.com/faq-about-working-with-the-goodhart-group', 'https://www.thegoodhartgroup.com/faq-our-move-to-compass-real-estate'])
  assert.ok(picked.every((u) => !/\/(listings|guide|category|tag)\//.test(u)))
  // Docs mode, as before Phase 2D, picked blog guides on this site.
  assert.ok(selectArticleUrls(ROOT, map, 5).every((u) => u.includes('/guide/')))
})

test('sections: 49 verified from 5 pages; stale 2018 post, personal contacts and repeated chrome left out', () => {
  const caps = captures()
  const rows = extractSections(caps)
  const { kept, dropped } = verifySections(rows, caps)
  assert.equal(kept.length, 49)
  assert.equal(dropped.length, 7)
  assert.ok(dropped.every((d) => d.check === 'stale' && /2018-07-31/.test(d.detail)))
  assert.ok(!kept.some((r) => /Talk To Our Experts|Call Or Text/i.test(r.title)), 'repeated block and personal contact card excluded')
  assert.ok(!kept.some((r) => /@|\[email removed\]/.test(r.content)))
  assert.ok(!kept.some((r) => /106 N Lee St/.test(r.content)), 'the 2018 temporary office address is never a fact')
  const home = kept.find((r) => r.title === 'Our Home Base')!
  assert.equal(home.category, 'offices')
  assert.equal(home.content, 'Compass Office\n1004 King Street, Alexandria, VA 22314')
  assert.ok(kept.find((r) => r.title === 'A Dedicated Group Of Experts'), 'joined heading spacing restored')
  for (const r of kept) assert.ok(plainPage(caps.find((c) => c.url === r.sourceUrl)!.markdown!).includes(r.excerpt))
  const topics = new Set(kept.map((r) => r.category))
  for (const t of ['offices', 'service_area', 'programs', 'process', 'client_situations', 'brokerage', 'availability']) assert.ok(topics.has(t), t)
})

test('sections: altered content, invented titles and wrong topics are rejected', () => {
  const caps = captures()
  const good = verifySections(extractSections(caps), caps).kept
  const concierge = good.find((r) => r.title === 'Compass Concierge')!
  const bad: KnowledgeRow[] = [
    { ...concierge, content: concierge.content.replace('up to five percent', 'up to ten percent') },
    { ...concierge, title: 'Compass Concierge Is Free' },
    { ...concierge, category: 'offices' },
    { ...concierge, excerpt: 'We pay for all repairs before you sell, with no repayment at all.' },
  ]
  const { kept, dropped } = verifySections(bad, caps)
  assert.equal(kept.length, 0)
  assert.deepEqual(dropped.map((d) => d.check), ['fabricated_field', 'fabricated_field', 'fabricated_field', 'fabricated_excerpt'])
})

test('agent demo: five caller questions answered by verbatim quotes with sources; commission question declined', () => {
  const caps = captures()
  const rows = verifySections(extractSections(caps), caps).kept
  const demo = runAgentDemo('real estate', rows)!
  assert.equal(demo.passed, true)
  const by = Object.fromEntries(demo.answers.map((a) => [a.question, a]))
  assert.equal(by['What areas do you serve?']!.citations[0]!.section, 'What areas does The Goodhart Group serve?')
  assert.match(by['My house needs repairs before I sell. Can you help cover the cost?']!.answer, /up to five percent of the list price or 25,000/)
  assert.match(by['Do you work with military families moving on PCS orders?']!.answer, /Permanent Change of Station \(PCS\)/)
  assert.equal(by['Where is your main office?']!.answer, 'Compass Office, 1004 King Street, Alexandria, VA 22314')
  assert.match(by['Are you available on weekends?']!.answer, /available seven days a week/)
  for (const a of demo.answers) {
    const page = plainPage(caps.find((c) => c.url === a.citations[0]!.sourceUrl)!.markdown!).replace(/\s+/g, ' ')
    for (const part of a.citations[0]!.quote.split(' … ')) assert.ok(page.includes(part.replace(/\s+/g, ' ')), `quote for "${a.question}" is verbatim: ${part}`)
  }
  assert.equal(demo.unsupported.answered, false)
  assert.equal(demo.unsupported.citations.length, 0)
  assert.match(demo.unsupported.reason, /commission/)
  // The same fact also appears in the brokerage FAQ, so removing the Concierge section still finds it there...
  const q = 'My house needs repairs before I sell. Can you help cover the cost?'
  const elsewhere = answer(q, rows.filter((r) => r.title !== 'Compass Concierge' && r.title !== 'Preparing Your Home & Innovative Marketing'))
  assert.match(elsewhere.answer, /fronts the cost of home improvements before you sell/)
  // ...and with no section that mentions it, the question is declined rather than answered from something unrelated.
  assert.equal(answer(q, rows.filter((r) => !/Concierge/.test(r.title + r.content))).answered, false)
  // Found while building the web demo: a one-keyword question matched another meaning ("our pool of Private Exclusives").
  const pool = answer('Do you have a pool?', rows)
  assert.equal(pool.answered, false)
  assert.match(pool.reason, /Too few key terms/)
  assert.equal(answer('Do you do home staging?', rows).citations[0]!.section, 'Home Staging Services Designed To Sell')
})

test('Rezora end to end: technical proof, business relevance and buying intent stay separate; illustrative label everywhere', async () => {
  const { o, store } = await runRezora()
  assert.equal(o.state, 'READY_FOR_REVIEW')
  assert.deepEqual(o.history.map((h) => h.state), ['DISCOVERED', 'RESEARCHING', 'RECIPE_SELECTED', 'PROOF_RUNNING', 'VERIFIED', 'READY_FOR_REVIEW'])
  assert.equal(o.assessment!.technicalProof.status, 'VERIFIED')
  assert.equal(o.assessment!.businessRelevance.level, 'strong')
  assert.equal(o.assessment!.businessRelevance.chosen!.target, 'customer_site')
  assert.equal(o.assessment!.buyingIntent.level, 'none', 'a verified proof is not demand')
  // The person's chosen pages are captured first; the selector fills the rest.
  const scrapes = o.proof!.requests.filter((r) => r.path === '/v1/scrapes').map((r) => (r.body as { url_to_scrape: string }).url_to_scrape)
  assert.deepEqual(scrapes.slice(0, 2), PINNED.map((u) => u.replace(/\/$/, '')))
  assert.equal(scrapes.length, 5)
  assert.ok(o.proof!.checks.every((c) => c.passed))
  assert.match(o.proof!.illustrative!.notice, /Illustrative example only/)
  assert.match(o.proof!.illustrative!.notice, /No relationship .* is known or implied, and the business has not been contacted/)
  // Proof page: draft, labelled, includes the demo, no personal contact data.
  const page = store.getProofPage(o.proofPageToken!)!
  assert.equal(publicView(page).status, 404)
  assert.equal(page.content.illustrativeNotice, o.proof!.illustrative!.notice)
  assert.equal(page.content.agentDemo!.passed, true)
  assert.ok(!JSON.stringify(page.content.preview).match(/@|\d{3}\.\d{3}\.\d{4}/))
  assert.ok(toProofDraftView(page))
  // Outreach: drafts only, every sentence grounded, the business framed as an example.
  assert.equal(o.outreach!.requiresHumanApproval, true)
  assert.ok(o.outreach!.drafts.every((d) => d.validation.every((c) => c.passed)), JSON.stringify(o.outreach!.drafts.map((d) => d.validation.filter((c) => !c.passed))))
  const cold = o.outreach!.drafts.find((d) => d.channel === 'cold_email')!
  assert.match(cold.body, /only as an example; they have not been contacted/)
  assert.doesNotMatch(cold.body, /your (customer|client)s? thegoodhartgroup|partner/i)
  assert.match(cold.body, /declines instead of guessing/)
  const v = toOpportunityView(o)
  assert.equal(v.proof!.illustrative!.business, 'thegoodhartgroup.com')
  assert.equal(v.proof!.agentDemo!.answers.length, 5)
})

test('Rezora gate: if the agent demo fails, the proof check fails and there is no pitch', async () => {
  const { o } = await runRezora()
  const broken = structuredClone(o)
  broken.proof!.checks = broken.proof!.checks.map((c) => (c.id === 'agent_demo' ? { ...c, passed: false } : c))
  assert.equal(outreachAllowed(broken).allowed, false)
})

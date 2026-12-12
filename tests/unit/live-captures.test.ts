// Tests on real pages captured through the Olostep connected tool on 2026-12-12 (see each fixture's provenance).
// They prove the parsers and decision rules on real markup. They do not exercise the REST client.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import type { SourceCapture } from '../../src/types/index.ts'
import { extractJobs, verifyJobs } from '../../src/lib/recipes/jobs.ts'
import { extractPricing, verifyPricing, distinctPrices } from '../../src/lib/recipes/pricing.ts'
import { extractKnowledge, verifyKnowledge, selectArticleUrls } from '../../src/lib/recipes/knowledge.ts'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { loadFixtures, replayFetcher } from '../../src/lib/olostep/replay.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { assessReTest, parseIssueList, parseIssuePage, parseProfile, qualify, runModeA, type CompetitorOpportunity } from '../../src/lib/signals/modeA.ts'
import { classifyIssue } from '../../src/lib/signals/github.ts'

const DIR = 'tests/fixtures/captured/'
const raw = (f: string) => JSON.parse(readFileSync(DIR + f, 'utf8'))
const cap = (f: string): SourceCapture => {
  const x = raw(f)
  return { url: x.url, capturedAt: '2026-12-12T08:30:00.000Z', via: 'replay_fixture', requestId: null, html: x.response.result.html_content, markdown: x.response.result.markdown_content, statusCode: 200 }
}

test('live Lever (Palantir): postings parse with department from the group heading and stated workplace type', () => {
  const c = cap('lever-palantir-2026-12-12.json')
  const rows = extractJobs([c])
  assert.equal(rows.length, 3, 'the first department group on the live board has 3 postings')
  assert.ok(rows.every((r) => r.company === 'Palantir' && r.department === 'Administrative' && r.employmentType === 'Full-time'))
  assert.deepEqual(rows.slice(0, 2).map((r) => [r.location, r.remote]), [['London, United Kingdom', 'onsite'], ['Singapore, Singapore', 'hybrid']])
  const v = verifyJobs(rows, [c])
  assert.equal(v.status, 'VERIFIED')
  assert.equal(v.dropped.length, 0)
  assert.equal(verifyJobs([{ ...rows[0]!, department: 'Engineering' }], [c]).dropped[0]!.check, 'fabricated_field')
})

test('live Shopify store: the repeated regular/sale price counts once and quick-shop variant prices are ignored', () => {
  const c = cap('shopify-deathwishcoffee-2026-12-12.json')
  const rows = extractPricing([c])
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[0]!.product, 'Dark Spirits Chocolate Rum Ball Coffee')
  assert.equal(rows[0]!.displayedPrice, '$29.99')
  assert.equal(rows[0]!.productUrl, 'https://www.deathwishcoffee.com/products/dark-spirits-chocolate-rumball')
  assert.ok(!rows.some((r) => ['$59.98', '$149.95'].includes(r.displayedPrice)), 'variant prices from the hidden quick-shop panel are not the card price')
  assert.equal(verifyPricing(rows, [c]).status, 'VERIFIED')
  assert.deepEqual(distinctPrices('Regular price $29.99 Sale price $29.99'), ['$29.99'])
  assert.deepEqual(distinctPrices('Regular price $29.99 Sale price $24.99'), ['$29.99', '$24.99'], 'a real sale stays ambiguous')
})

test('live docs (ai-sdk.dev): the map selection and five real pages produce verified knowledge records', () => {
  const map = raw('knowledge-aisdk-map-2026-12-12.json').response.urls as string[]
  assert.deepEqual(selectArticleUrls('https://ai-sdk.dev/docs', map), [
    'https://ai-sdk.dev/docs/advanced',
    'https://ai-sdk.dev/docs/advanced/backpressure',
    'https://ai-sdk.dev/docs/advanced/caching',
    'https://ai-sdk.dev/docs/advanced/model-as-router',
    'https://ai-sdk.dev/docs/advanced/multiple-streamables',
  ])
  const caps = readdirSync(DIR).filter((f) => /^knowledge-aisdk-\d/.test(f)).map(cap)
  const rows = extractKnowledge(caps)
  assert.deepEqual(rows.map((r) => r.title), ['Advanced', 'Backpressure', 'Caching', 'Language Models as Routers', 'Multiple Streamables'])
  assert.ok(rows.every((r) => !/Search…|GitHub repository|Deploy and Scale/.test(r.excerpt + r.content)), 'shared navigation and footer are filtered out')
  assert.equal(verifyKnowledge(rows, caps).status, 'VERIFIED')
})

// ---------- Mode A on real GitHub captures ----------

test('Mode A: the live issue search page parses into numbered, dated, attributed issues', () => {
  const { items, total } = parseIssueList(raw('modeA/issue-list.json').response.result.markdown_content, 'firecrawl/firecrawl')
  assert.equal(total, 21)
  assert.equal(items.length, 5)
  assert.deepEqual(items[0], {
    number: 3552,
    title: '[Bug] firecrawl agent fails with "Refusal: Error: Agent reached max credits" on every SPA careers URL, regardless of model or credit cap',
    url: 'https://github.com/firecrawl/firecrawl/issues/3552',
    author: 'author-3552',
    openedAt: '2026-05-18T00:00:00.000Z',
    updatedAt: '2026-10-10T00:00:00.000Z',
    labels: [],
  })
  assert.deepEqual(items[4]!.labels, ['self-host'])
})

test('Mode A: issue pages yield state, author, date, body, linked fix PRs and self-hosted context', () => {
  const p = parseIssuePage(raw('modeA/issue-5956.json').response.result.markdown_content, 'https://github.com/firecrawl/firecrawl/issues/5956')
  assert.equal(p.state, 'open')
  assert.equal(p.author, 'author-5956')
  assert.equal(p.openedAt, '2026-11-21T00:00:00.000Z')
  assert.deepEqual(p.linkedPullRequests, ['https://github.com/firecrawl/firecrawl/pull/5960'])
  assert.equal(p.selfHosted, true)
  assert.match(p.body, /react\.dev/)
  const q = parseIssuePage(raw('modeA/issue-3552.json').response.result.markdown_content, 'https://github.com/firecrawl/firecrawl/issues/3552')
  assert.equal(q.selfHosted, false)
  assert.deepEqual(q.linkedPullRequests, [])
  const sig = classifyIssue({ url: q.url, title: q.title, body: q.body, state: 'open', createdAt: q.openedAt, updatedAt: '2026-10-10T00:00:00.000Z', capturedAt: '2026-12-12T08:30:00.000Z' }, new Date('2026-12-12T08:30:00Z'))
  assert.equal(sig.category, 'C_commercial_friction')
  assert.equal(sig.technicallyTestable, true)
})

test('Mode A: profiles only yield a company from an explicit organization link, never from a location', () => {
  const none = parseProfile(raw('modeA/profile-author-5956.json').response.result.markdown_content, 'author-5956')
  assert.equal(none.name, 'Author B')
  assert.equal(none.company, null, '"Placeholder Town" is a location, not a company')
  const b = parseProfile(raw('modeA/profile-author-3552.json').response.result.markdown_content, 'author-3552')
  assert.equal(b.company, null)
  const withOrg = parseProfile('Jane Doe janedoe\n====\n\n*   [@acme-data](https://github.com/acme-data)\n*   Berlin\n', 'janedoe') // synthetic
  assert.equal(withOrg.company, 'acme-data')
  const own = parseProfile('Acme acmeio\n====\n\n*   [https://acmeio.com](https://acmeio.com)\n', 'acmeio') // synthetic
  assert.equal(own.company, 'acmeio.com')
  assert.match(own.companyEvidence!, /account name matches the domain/)
  const personal = parseProfile('Jo jo-dev\n====\n\n*   [https://jo.blog](https://jo.blog)\n', 'jo-dev') // synthetic: a personal site is not a company
  assert.equal(personal.company, null)
})

test('Mode A: re-test assessment never claims more than the capture shows', () => {
  const react = raw('modeA/proof-react-dev.json').response.result.markdown_content
  assert.equal(assessReTest(react, 200).outcome, 'VERIFIED')
  const magnite = raw('modeA/proof-smartrecruiters-magnite.json').response.result.markdown_content
  const m = assessReTest(magnite, 200)
  assert.equal(m.outcome, 'INCONCLUSIVE')
  assert.match(m.observed, /nothing to extract/)
  assert.equal(assessReTest('', 200).outcome, 'FAILED')
  assert.equal(assessReTest(null, 503).outcome, 'FAILED')
  assert.equal(assessReTest('Attention Required! Verify you are human. '.repeat(10), 200).outcome, 'FAILED')
  assert.equal(assessReTest('# 404\nPage not found', 200).outcome, 'FAILED')
})

test('Mode A end to end on the real captures: 4 genuine signals examined, none qualified, every reason recorded', async () => {
  const ledger = new CreditLedger({ maxPerRun: 30, maxPerProspect: 30 })
  const client = new OlostepClient({ apiKey: 'replay', ledger, runId: 'r', fetcher: replayFetcher(loadFixtures(DIR + 'modeA')), sleep: async () => {} })
  const run = await runModeA({ client, repo: 'firecrawl/firecrawl', query: 'scrape empty', maxIssues: 4, now: () => new Date('2026-12-12T08:30:00Z') })
  assert.equal(run.totalMatching, 21)
  assert.deepEqual(run.counts, { examined: 4, qualified: 0, reviewOnly: 0, rejected: 4, proofsRun: 0 })
  const [a, b, c, d] = run.examined
  assert.equal(a!.test?.ourTest, null, 'no re-test is spent on an author with no public company')
  assert.ok(a!.reasons.some((r) => /names no company/.test(r)))
  assert.ok(b!.reasons.some((r) => /fix is already in progress/.test(r)))
  assert.ok(b!.reasons.some((r) => /self-hosted/.test(r)))
  assert.ok(c!.reasons.some((r) => /No public page/.test(r)))
  assert.ok(d!.reasons.some((r) => /not checked/.test(r)))
  assert.ok(run.examined.every((x) => !x.outreachAllowed))
  // Credits: 1 list + 4 issues + 1 profile, estimated because the captures carry no cost.
  assert.equal(ledger.summary().estimatedUnreported, 6)
})

test('Mode A: a lead only qualifies with an open, fresh, unresolved issue, a named company and a verified re-test (synthetic)', () => {
  const now = new Date('2026-12-12T00:00:00Z')
  const issue = { number: 1, title: 'Scrape returns empty markdown', url: 'https://github.com/o/r/issues/1', author: 'dev', openedAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-05T00:00:00.000Z', labels: [] }
  const page = { url: issue.url, title: issue.title, state: 'open' as const, author: 'dev', openedAt: issue.openedAt, body: 'Scraping https://shop.acme.test/catalog returns empty markdown.', linkedPullRequests: [], selfHosted: false }
  const signal = classifyIssue({ url: issue.url, title: issue.title, body: page.body, state: 'open', createdAt: issue.openedAt, updatedAt: issue.updatedAt, capturedAt: now.toISOString() }, now)
  signal.identityConfidence = 'probable'
  const rec: CompetitorOpportunity = {
    issue, page, signal, decision: 'REJECTED', reasons: [], outreachAllowed: false, capturedAt: now.toISOString(),
    profile: { login: 'dev', url: 'https://github.com/dev', name: 'Dev', company: 'acme', companyEvidence: 'Organization link @acme', website: null },
    test: { signalId: signal.id, originallyReported: '', ourTest: 'Olostep scrape', observedResult: 'ok', outcome: 'VERIFIED', limitations: [] },
  }
  qualify(rec, now)
  assert.equal(rec.decision, 'QUALIFIED', rec.reasons.join(' | '))
  assert.equal(rec.outreachAllowed, true)
  qualify({ ...rec, test: { ...rec.test!, outcome: 'INCONCLUSIVE' } }, now)
  const stale = { ...rec, issue: { ...issue, updatedAt: '2026-06-01T00:00:00.000Z' } }
  qualify(stale, now)
  assert.equal(stale.decision, 'REJECTED')
  assert.ok(stale.reasons.some((r) => /No activity/.test(r)))
})

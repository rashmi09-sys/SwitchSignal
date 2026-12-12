import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseMeta, parseOlostepJson, prospectsFromTag, ycOssTagUrl } from '../../src/lib/discovery/ycoss.ts'
import { RunCompetitorsRequest, RunProspectRequest, ApproveProofRequest, toOpportunityView, toQueueView, toCompetitorRunView, toPublicProof } from '../../src/lib/api/contracts.ts'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { loadFixtures, replayFetcher } from '../../src/lib/olostep/replay.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { MemoryStore } from '../../src/lib/storage/store.ts'
import { makeProspect, runProspect } from '../../src/lib/pipeline/prospect.ts'
import { queueMetrics, rankedQueue, importCsv, runQueue } from '../../src/lib/jobs/queue.ts'
import { runModeA } from '../../src/lib/signals/modeA.ts'
import { approve } from '../../src/lib/proof/page.ts'
import { SYNTHETIC } from '../helpers/sites.ts'

test('yc-oss: the live meta.json (as Olostep returns it, with escaped underscores) parses', () => {
  const md = JSON.parse(readFileSync('tests/fixtures/captured/yc-oss-meta-2026-12-12.json', 'utf8')).response.result.markdown_content
  const meta = parseMeta(md)
  assert.equal(meta.lastUpdated, '2026-12-11T12:53:20.034Z')
  assert.deepEqual(meta.tags.find((t) => t.slug === 'ai'), { slug: 'ai', name: 'AI', count: 1919, api: 'https://yc-oss.github.io/api/tags/ai.json' })
  assert.equal(ycOssTagUrl('ai'), 'https://yc-oss.github.io/api/tags/ai.json')
})

test('yc-oss: tag records become ranked prospects; missing websites, bad URLs and duplicates are reported (synthetic records)', () => {
  const md = JSON.stringify([
    { name: 'Alpha_AI', website: 'https://alpha.test' },
    { name: 'NoSite' },
    { name: 'Alpha again', website: 'https://www.alpha.test/' },
    { name: 'Local', website: 'http://localhost:3000' },
    { name: 'Beta', website: 'beta.test' },
  ]).replaceAll('_', '\\_')
  const { prospects, skipped } = prospectsFromTag(md, 'ai', 10, new Date('2026-12-12T00:00:00Z'))
  assert.deepEqual(prospects.map((p) => [p.domain, p.listingRank, p.name]), [['alpha.test', 1, 'Alpha_AI'], ['beta.test', 5, 'Beta']])
  assert.match(prospects[0]!.discoverySource, /yc-oss tag "ai" .* rank 1, captured 2026-12-12/)
  assert.deepEqual(skipped.map((s) => s.reason), ['No website in the record', 'Duplicate domain', 'Non-standard ports are not allowed'])
  assert.throws(() => parseOlostepJson('not json'))
})

test('contracts: request schemas reject bad input', () => {
  assert.equal(RunProspectRequest.safeParse({ url: '' }).success, false)
  assert.equal(RunCompetitorsRequest.safeParse({ repo: 'firecrawl' }).success, false)
  assert.equal(RunCompetitorsRequest.safeParse({ repo: 'firecrawl/firecrawl', maxIssues: 50 }).success, false)
  assert.deepEqual(RunCompetitorsRequest.parse({ repo: 'firecrawl/firecrawl' }), { repo: 'firecrawl/firecrawl', query: '', maxIssues: 3 })
  assert.equal(ApproveProofRequest.safeParse({ by: ' ' }).success, false)
})

test('contracts: views carry decisions and evidence but no request bodies, keys or raw captures', async () => {
  const store = new MemoryStore()
  const client = new OlostepClient({ apiKey: 'secret-key-123', ledger: new CreditLedger({ maxPerRun: 100, maxPerProspect: 20 }), runId: 'r', fetcher: replayFetcher(SYNTHETIC), sleep: async () => {} })
  const deps = { client, store, llm: null, selection: { sampleJobBoards: [], sampleCatalogs: [] }, now: () => new Date('2026-12-12T07:00:00Z') }
  const p = makeProspect('https://agentdocs.test/', 'test')
  if ('error' in p) throw new Error(p.error)
  const o = await runProspect(p, deps)
  const view = toOpportunityView(o)
  const text = JSON.stringify(view)
  assert.equal(view.proof?.rowCount, 5)
  assert.equal(view.outreach?.drafts.length, 4)
  assert.ok(!text.includes('secret-key-123'))
  assert.ok(!text.includes('url_to_scrape'), 'request bodies stay server-side')
  importCsv(store, 'domain\nhirewire.test\n', 'test')
  await runQueue(deps, 5)
  const q = toQueueView(queueMetrics(store), rankedQueue(store))
  assert.equal(q.items.length, 1)
  const page = store.getProofPage(o.proofPageToken!)!
  assert.equal(toPublicProof(page).status, 404)
  const pub = toPublicProof(approve(page, 'Rashmi'))
  assert.equal(pub.status, 200)
  assert.ok(pub.status === 200 && pub.body.reproducibleCode.curl.includes('$OLOSTEP_API_KEY'))
})

test('contracts: competitor run view keeps every reason and the re-test limitations', async () => {
  const client = new OlostepClient({ apiKey: 'k', ledger: new CreditLedger({ maxPerRun: 30, maxPerProspect: 30 }), runId: 'r', fetcher: replayFetcher(loadFixtures('tests/fixtures/captured/modeA')), sleep: async () => {} })
  const run = await runModeA({ client, repo: 'firecrawl/firecrawl', query: 'scrape empty', maxIssues: 4, now: () => new Date('2026-12-12T08:30:00Z') })
  const v = toCompetitorRunView(run)
  assert.equal(v.signals.length, 4)
  assert.equal(v.signals[0]!.retest?.outcome, 'INCONCLUSIVE')
  assert.ok(v.signals[0]!.retest!.limitations.some((l) => /did not run the competitor/.test(l)))
  assert.deepEqual(v.signals[1]!.linkedFixes, ['https://github.com/firecrawl/firecrawl/pull/5960'])
  assert.ok(v.signals.every((s) => s.outreachAllowed === false && s.reasons.length > 0))
})

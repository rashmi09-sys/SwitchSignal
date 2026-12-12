// Regenerates docs/examples from saved captures. Real and synthetic outputs go to separate folders and
// every file carries a _meta block saying which it is. Run: node scripts/build-examples.ts
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { OlostepClient } from '../src/lib/olostep/client.ts'
import { loadFixtures, replayFetcher, type ReplayFixture } from '../src/lib/olostep/replay.ts'
import { CreditLedger } from '../src/lib/credits/ledger.ts'
import { MemoryStore } from '../src/lib/storage/store.ts'
import { makeProspect, runProspect, type PipelineDeps } from '../src/lib/pipeline/prospect.ts'
import { queueMetrics, rankedQueue, runQueue, importCsv } from '../src/lib/jobs/queue.ts'
import { parseOlostepJson, selectNewestActive, SELECTION_RULE } from '../src/lib/discovery/ycoss.ts'
import { runModeAMulti } from '../src/lib/signals/modeA.ts'
import { toCompetitorRunView, toDashboardView, toOpportunityView, toProofDraftView, toQueueView } from '../src/lib/api/contracts.ts'
import { MODE_A_MANUAL_EXTRAS, MODE_A_SEARCHES } from '../src/lib/signals/searches.ts'
import { SAMPLE_CATALOGS, SAMPLE_JOB_BOARDS, SYNTHETIC } from '../tests/helpers/sites.ts'

const NOW = () => new Date('2026-12-12T15:00:00Z')
const write = (dir: string, name: string, meta: Record<string, unknown>, data: unknown) => {
  mkdirSync(dir, { recursive: true })
  writeFileSync(`${dir}/${name}`, JSON.stringify({ _meta: meta, data }, null, 2) + '\n')
}

async function prospects(fixtures: ReplayFixture[], csv: string, source: string, selection: PipelineDeps['selection'] = { sampleJobBoards: [], sampleCatalogs: [] }) {
  const store = new MemoryStore()
  const ledger = new CreditLedger({ maxPerRun: 500, maxPerProspect: 50 }, (e) => store.appendCreditEvent(e))
  const client = new OlostepClient({ apiKey: 'replay', ledger, runId: 'examples', fetcher: replayFetcher(fixtures), sleep: async () => {} })
  const deps: PipelineDeps = { client, store, llm: null, selection, now: NOW }
  importCsv(store, csv, source, NOW())
  await runQueue(deps, 50)
  return { store, ledger, ranked: rankedQueue(store) }
}

// ---------- Real ----------
const REAL = 'docs/examples/real'
const realMeta = (what: string, extra: Record<string, unknown> = {}) => ({
  source: 'real-captures',
  what,
  captured: '2026-12-12 through the Olostep connected tool (MCP), replayed through this codebase. Not a live REST run.',
  ...extra,
})

const yc = 'tests/fixtures/captured/ycoss-ai-assistant-2026-12-12.json'
if (existsSync(yc)) {
  const md = JSON.parse(readFileSync(yc, 'utf8')).response.result.markdown_content
  const picks = selectNewestActive(parseOlostepJson(md) as never[], 5)
  const csv = 'domain,name,rank\n' + picks.map((p: { website?: string; name?: string }, i) => `${p.website},"${p.name}",${i + 1}`).join('\n') + '\n'
  const { store, ranked } = await prospects(loadFixtures('tests/fixtures/captured/modeB'), csv, 'yc-oss tag "ai-assistant"')
  const opps = ranked.map(toOpportunityView)
  write(REAL, 'opportunities.json', realMeta('Mode B: five YC AI-assistant companies, full workflow', { selectionRule: SELECTION_RULE }), opps)
  write(REAL, 'queue.json', realMeta('Ranked Monday-morning queue with metrics. Credit figures here are replay estimates; see credits.json for the dashboard-confirmed spend.'), toQueueView(queueMetrics(store), ranked))
  const ready = ranked.find((o) => o.proofPageToken)
  // Since Phase 2C no real prospect reaches a proof page (Rezora waits for a customer site), so remove any stale one.
  if (!ready && existsSync(`${REAL}/proof-page-draft.json`)) rmSync(`${REAL}/proof-page-draft.json`)
  if (ready) write(REAL, 'proof-page-draft.json', realMeta(`Proof page for ${ready.prospect.name} as the team sees it before approval. The public route returns 404 until a named person approves it. The token is regenerated on every build.`), toProofDraftView(store.getProofPage(ready.proofPageToken!)))

  // The same real Rezora capture with the weak own-docs proof forced: technically VERIFIED, commercially weak, no outreach.
  {
    const store2 = new MemoryStore()
    const client2 = new OlostepClient({ apiKey: 'replay', ledger: new CreditLedger({ maxPerRun: 500, maxPerProspect: 50 }), runId: 'examples-weak', fetcher: replayFetcher(loadFixtures('tests/fixtures/captured/modeB')), sleep: async () => {} })
    const rez = picks.find((p: { name?: string }) => p.name === 'Rezora IO') as { website: string; name: string } | undefined
    const p = rez && makeProspect(rez.website, 'yc-oss tag "ai-assistant"', 4, rez.name, NOW())
    if (p && !('error' in p)) {
      const o = await runProspect(p, { client: client2, store: store2, llm: null, selection: { sampleJobBoards: [], sampleCatalogs: [] }, now: NOW, allowWeakProof: true })
      write(REAL, 'opportunity-weak-proof.json', realMeta('Rezora IO run with --allow-weak-proof: the own-docs proof verifies technically, business relevance is weak, so no outreach. Shows the three assessment answers disagreeing.'), toOpportunityView(o))
    }
  }

  const lists = JSON.parse(readFileSync('tests/fixtures/captured/modeA-multi/lists.json', 'utf8')) as ReplayFixture[]
  const fx = [...lists, ...loadFixtures('tests/fixtures/captured/modeA-multi/pages'), ...loadFixtures('tests/fixtures/captured/modeA')]
  const client = new OlostepClient({ apiKey: 'replay', ledger: new CreditLedger({ maxPerRun: 500, maxPerProspect: 500 }), runId: 'examples-a', fetcher: replayFetcher(fx), sleep: async () => {} })
  const run = await runModeAMulti({ client, searches: MODE_A_SEARCHES, maxExamined: 40, extra: MODE_A_MANUAL_EXTRAS, now: NOW })
  write(REAL, 'competitor-signals.json', realMeta('Mode A across 7 competitor repositories: every listed issue with its screening outcome, and full examinations'), {
    ...toCompetitorRunView({ competitorRepo: 'multiple', query: 'see searches', listUrl: '', startedAt: run.startedAt, finishedAt: run.finishedAt, totalMatching: null, examined: run.examined, counts: { examined: run.counts.examined, qualified: run.counts.qualified, reviewOnly: run.counts.reviewOnly, rejected: run.counts.rejected, proofsRun: run.counts.proofsRun }, notes: run.notes }),
    searches: run.searches,
    screened: run.screened.map((s) => ({ url: s.issue.url, title: s.issue.title, updatedAt: s.issue.updatedAt, examined: s.fetched, reason: s.reason })),
  })
  const credits = JSON.parse(readFileSync('docs/examples/credits-ledger.json', 'utf8'))
  write(REAL, 'credits.json', realMeta('Credit consumption confirmed against the Olostep dashboard'), credits)
  write(REAL, 'dashboard.json', realMeta('Dashboard metrics from the real Mode A and Mode B runs'), toDashboardView(ranked, run, { session: { actual: credits.totals.actual, estimatedUnreported: 0, unknownCalls: 0, ambiguousCalls: 0, calls: credits.totals.requests, cacheHits: 0, complete: false }, account: { remaining: credits.dashboard.after, asOf: credits.dashboard.checkedAt } }))
}

// ---------- Synthetic ----------
const SYN = 'docs/examples/synthetic'
const synMeta = (what: string) => ({ source: 'synthetic', what, note: 'Invented .test sites from tests/helpers/sites.ts. Shows the shapes and a positive path; not evidence about real companies.' })
;{
  const { store, ranked } = await prospects(SYNTHETIC, 'domain\nagentdocs.test\nhirewire.test\npricepulse.test\nsunrisebakery.test\n', 'synthetic demo', { sampleJobBoards: SAMPLE_JOB_BOARDS, sampleCatalogs: SAMPLE_CATALOGS })
  write(SYN, 'opportunities.json', synMeta('Mode B on four synthetic sites'), ranked.map(toOpportunityView))
  write(SYN, 'queue.json', synMeta('Queue view'), toQueueView(queueMetrics(store), ranked))
}
console.log('Examples written to docs/examples/real and docs/examples/synthetic')

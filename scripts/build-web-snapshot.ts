// Builds web/data/snapshot.json: everything the web app shows in Captured Demo mode.
// Nothing here is hand-written data. Every number comes from running the SwitchSignal engine over the responses
// captured from Olostep on 2026-12-12 (tests/fixtures/captured), plus the dashboard-confirmed credit ledger and the
// request log read from the Olostep dashboard (docs/examples). No network access, no credits.
// Run: node scripts/build-web-snapshot.ts
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { OlostepClient } from '../src/lib/olostep/client.ts'
import { loadFixtures, replayFetcher, type ReplayFixture } from '../src/lib/olostep/replay.ts'
import { CreditLedger } from '../src/lib/credits/ledger.ts'
import { MemoryStore } from '../src/lib/storage/store.ts'
import { makeProspect, runProspect, estimateProspectCredits } from '../src/lib/pipeline/prospect.ts'
import { parseOlostepJson, selectNewestActive, SELECTION_RULE } from '../src/lib/discovery/ycoss.ts'
import { runModeAMulti } from '../src/lib/signals/modeA.ts'
import { toCompetitorRunView, toOpportunityView } from '../src/lib/api/contracts.ts'
import { MODE_A_MANUAL_EXTRAS, MODE_A_SEARCHES } from '../src/lib/signals/searches.ts'
import { RECIPES } from '../src/lib/recipes/index.ts'
import { DEMO_QUESTIONS } from '../src/lib/agent/answer.ts'
import { CREDIT_ESTIMATES } from '../src/lib/credits/ledger.ts'
import type { Opportunity, ProofPage, RecipeId, SourceCapture } from '../src/types/index.ts'

const OUT = 'web/data/snapshot.json'
const CAP = 'tests/fixtures/captured/'
const BENCH_AT = new Date('2026-12-12T14:50:00Z') // Phase 2B captures, ~20:15 IST
const CS_AT = new Date('2026-12-12T16:03:00Z') // Phase 2D captures finished 21:33 IST (dashboard log)

/** Tokens are normally random per proof page. The snapshot needs a stable one; it is not a secret (drafts are never served publicly). */
const stableToken = (seed: string) => createHash('sha256').update(seed).digest('base64url').slice(0, 32)

function client(fixtures: ReplayFixture[], runId: string) {
  const ledger = new CreditLedger({ maxPerRun: 500, maxPerProspect: 50 })
  return new OlostepClient({ apiKey: 'replay', ledger, runId, fetcher: replayFetcher(fixtures), sleep: async () => {} })
}

interface Entry {
  key: string
  runId: string
  opportunity: Opportunity
}

const entries: Entry[] = []
const pages: Record<string, { page: ProofPage; key: string }> = {}

// ---------- Run 1: the original five-company benchmark (Phase 2B captures, judged by the current engine) ----------
const ycFix = JSON.parse(readFileSync(`${CAP}ycoss-ai-assistant-2026-12-12.json`, 'utf8'))
const ycRows = parseOlostepJson(ycFix.response.result.markdown_content) as Array<Record<string, unknown>>
const picks = selectNewestActive(ycRows as never, 5) as Array<{ name: string; website: string; one_liner?: string; batch?: string; team_size?: number; url?: string; launched_at?: number }>
{
  const c = client(loadFixtures(`${CAP}modeB`), 'benchmark')
  const store = new MemoryStore()
  for (const [i, r] of picks.entries()) {
    const p = makeProspect(r.website, 'yc-oss tag "ai-assistant"', i + 1, r.name, BENCH_AT)
    if ('error' in p) throw new Error(p.error)
    const o = await runProspect(p, { client: c, store, llm: null, selection: { sampleJobBoards: [], sampleCatalogs: [] }, now: () => BENCH_AT })
    entries.push({ key: `benchmark:${p.id}`, runId: 'benchmark', opportunity: o })
  }
}

// ---------- Run 2: Rezora IO on an illustrative customer website (Phase 2D captures) ----------
const CUSTOMER_SITE = ['https://www.thegoodhartgroup.com/', 'https://www.thegoodhartgroup.com/selling-your-home/', 'https://www.thegoodhartgroup.com/buying-a-house-in-dc-alexandria/']
{
  const c = client([...loadFixtures(`${CAP}modeB`), ...loadFixtures(`${CAP}customerSite`)], 'rezora-customer-site')
  const store = new MemoryStore()
  const rez = picks.find((x) => x.name === 'Rezora IO')!
  const p = makeProspect(rez.website, 'yc-oss tag "ai-assistant"', picks.indexOf(rez) + 1, rez.name, CS_AT)
  if ('error' in p) throw new Error(p.error)
  const o = await runProspect(p, { client: c, store, llm: null, selection: { sampleJobBoards: [], sampleCatalogs: [] }, now: () => CS_AT, customerSites: { 'real estate': CUSTOMER_SITE } })
  const page = store.getProofPage(o.proofPageToken!)!
  const token = stableToken('rezora-customer-site-2026-12-12')
  page.token = token
  page.content.downloads = { json: `/proof/${token}/data.json`, csv: `/proof/${token}/data.csv` }
  o.proofPageToken = token
  entries.push({ key: `rezora-customer-site:${p.id}`, runId: 'rezora-customer-site', opportunity: o })
  pages[token] = { page, key: `rezora-customer-site:${p.id}` }
}

// ---------- Analysis: Rezora's own-docs proof, forced (Phase 2C re-judgement of the Phase 2B capture) ----------
let ownDocs: Opportunity
{
  const c = client(loadFixtures(`${CAP}modeB`), 'rezora-own-docs')
  const rez = picks.find((x) => x.name === 'Rezora IO')!
  const p = makeProspect(rez.website, 'yc-oss tag "ai-assistant"', picks.indexOf(rez) + 1, rez.name, BENCH_AT)
  if ('error' in p) throw new Error(p.error)
  ownDocs = await runProspect(p, { client: c, store: new MemoryStore(), llm: null, selection: { sampleJobBoards: [], sampleCatalogs: [] }, now: () => BENCH_AT, allowWeakProof: true })
}

// ---------- Recipe validation captures (Phase 2A): the three recipes on real pages ----------
const cap = (f: string): SourceCapture => {
  const x = JSON.parse(readFileSync(CAP + f, 'utf8'))
  return { url: x.url, capturedAt: '2026-12-12T08:25:00.000Z', via: 'replay_fixture', requestId: null, html: x.response.result.html_content, markdown: x.response.result.markdown_content, statusCode: 200 }
}
function recipeRun(id: string, title: string, recipe: RecipeId, files: string[], note: string) {
  const caps = files.map(cap)
  const provenance = files.map((f) => String(JSON.parse(readFileSync(CAP + f, 'utf8')).provenance ?? ''))
  const r = RECIPES[recipe]
  const candidates = r.extract(caps as never)
  const v = r.verify(candidates as never, caps as never)
  return {
    id,
    title,
    recipe,
    note,
    status: v.status,
    summary: v.summary,
    rowsTotal: v.rows.length,
    candidates: candidates.length,
    rows: v.rows.slice(0, 25),
    dropped: v.dropped,
    checks: v.checks,
    sources: caps.map((c) => c.url),
    requests: files.length,
    provenance,
  }
}
const knowledgeFiles = readdirSync(CAP).filter((f) => /^knowledge-aisdk-\d/.test(f)).sort()
const recipeRuns = [
  recipeRun('aisdk-docs', 'ai-sdk.dev documentation', 'knowledge', knowledgeFiles, 'Five pages picked by the docs selector from a live site map'),
  recipeRun('anthropic-greenhouse', 'Anthropic careers (Greenhouse)', 'jobs', ['greenhouse-anthropic-2026-12-12.json'], 'Live Greenhouse board'),
  recipeRun('palantir-lever', 'Palantir careers (Lever)', 'jobs', ['lever-palantir-2026-12-12.json'], 'Live Lever board'),
  recipeRun('deathwish-shopify', 'Death Wish Coffee (Shopify store)', 'pricing', ['shopify-deathwishcoffee-2026-12-12.json'], 'Live Shopify catalog'),
  recipeRun('books-toscrape', 'Books to Scrape (test storefront)', 'pricing', ['books-toscrape-2026-12-12.json'], 'Public scraping test site; never a prospect'),
]

// ---------- Mode A: competitor pain discovery across 7 repositories ----------
const lists = JSON.parse(readFileSync(`${CAP}modeA-multi/lists.json`, 'utf8')) as ReplayFixture[]
const modeAFx = [...lists, ...loadFixtures(`${CAP}modeA-multi/pages`), ...loadFixtures(`${CAP}modeA`)]
const run = await runModeAMulti({ client: client(modeAFx, 'modeA'), searches: MODE_A_SEARCHES, maxExamined: 40, extra: MODE_A_MANUAL_EXTRAS, now: () => BENCH_AT })
const modeA = {
  ...toCompetitorRunView({ competitorRepo: 'multiple', query: 'see searches', listUrl: '', startedAt: run.startedAt, finishedAt: run.finishedAt, totalMatching: null, examined: run.examined, counts: { examined: run.counts.examined, qualified: run.counts.qualified, reviewOnly: run.counts.reviewOnly, rejected: run.counts.rejected, proofsRun: run.counts.proofsRun }, notes: run.notes }),
  listed: run.counts.listed,
  screenedOut: run.counts.screenedOut,
  searches: run.searches,
  screened: run.screened.map((s) => ({ url: s.issue.url, title: s.issue.title, number: s.issue.number, updatedAt: s.issue.updatedAt, examined: s.fetched, reason: s.reason ?? null })),
}

// ---------- Assemble ----------
const credits = JSON.parse(readFileSync('docs/examples/credits-ledger.json', 'utf8'))
const requestLog = JSON.parse(readFileSync('docs/examples/olostep-request-log.json', 'utf8'))
const commit = (() => {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
  } catch {
    return null
  }
})()

const snapshot = {
  schema: 1,
  builtFrom: { engineCommit: commit, fixtures: CAP, note: 'Generated by scripts/build-web-snapshot.ts from captured Olostep responses. Not live.' },
  disclosure:
    'Captured demo: real Olostep responses captured on 12 Dec 2026 through the Olostep connected tool, replayed through the SwitchSignal engine. Nothing on these screens was fetched live.',
  runs: [
    {
      id: 'benchmark',
      label: 'Original benchmark',
      kind: 'benchmark',
      capturedAt: BENCH_AT.toISOString(),
      description: 'Five YC "AI assistant" companies chosen by a fixed rule, researched with each company’s own pages. Judged by the current engine.',
      selectionRule: SELECTION_RULE,
    },
    {
      id: 'rezora-customer-site',
      label: 'Rezora customer-site proof',
      kind: 'follow-up',
      capturedAt: CS_AT.toISOString(),
      description: 'Rezora IO re-run with an illustrative real-estate website as the sample. A separate run: the benchmark result is kept as it was.',
      selectionRule: null,
    },
  ],
  /** The whole captured yc-oss list, searchable in saved mode. Not researched. */
  directory: { source: 'YC directory via yc-oss, tag "AI assistant"', capturedAt: '2026-12-12', rows: (ycRows as Array<{ name: string; website?: string; one_liner?: string; batch?: string; status?: string; url?: string }>).map((r) => { let domain: string | null = null; try { domain = r.website ? new URL(r.website).hostname.replace(/^www\./, '').toLowerCase() : null } catch { /* keep null */ } return { name: r.name, website: r.website || null, domain, oneLiner: r.one_liner ?? null, batch: r.batch ?? null, status: r.status ?? null, ycUrl: r.url ?? null } }) },
  /** Further candidates from the same captured yc-oss list, by the same selection rule. Not researched. */
  candidates: (selectNewestActive(ycRows as never, 50) as Array<{ name: string; website: string; one_liner?: string; batch?: string }>).map((r, i) => ({ rank: i + 1, name: r.name, website: r.website, domain: new URL(r.website).hostname.replace(/^www\./, ''), oneLiner: r.one_liner ?? null, batch: r.batch ?? null })),
  companies: Object.fromEntries(picks.map((r) => [new URL(r.website).hostname.replace(/^www\./, ''), { name: r.name, website: r.website, oneLiner: r.one_liner ?? null, batch: r.batch ?? null, teamSize: r.team_size ?? null, ycUrl: r.url ?? null, launchedAt: r.launched_at ? new Date(r.launched_at * 1000).toISOString() : null }])),
  opportunities: entries.map((e) => ({ key: e.key, runId: e.runId, opportunity: e.opportunity, view: toOpportunityView(e.opportunity) })),
  proofPages: pages,
  ownDocs: { opportunity: ownDocs, view: toOpportunityView(ownDocs) },
  recipeRuns,
  modeA,
  credits,
  requestLog,
  estimates: { perProspect: estimateProspectCredits(), perCall: CREDIT_ESTIMATES },
  demoQuestions: DEMO_QUESTIONS,
}

mkdirSync('web/data', { recursive: true })
writeFileSync(OUT, JSON.stringify(snapshot) + '\n')
const size = (JSON.stringify(snapshot).length / 1024).toFixed(0)
console.log(`Wrote ${OUT} (${size} KB): ${entries.length} opportunities, ${Object.keys(pages).length} proof page, ${recipeRuns.length} recipe runs, ${modeA.signals.length} examined signals, ${modeA.screened.length} listed issues`)

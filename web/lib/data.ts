import { isLiveRun, liveEntries, liveRuns } from './live'
import { snapshot, type OpportunityEntry, type RunInfo } from './snapshot'
import type { Opportunity } from '../../src/types/index.ts'

/** Competitors and their public repositories (Mode A searches). Repo → competitor name. */
export const COMPETITORS: Record<string, string> = {
  'firecrawl/firecrawl': 'Firecrawl',
  'firecrawl/firecrawl-mcp-server': 'Firecrawl',
  'unclecode/crawl4ai': 'Crawl4AI',
  'apify/crawlee': 'Crawlee (Apify)',
  'tavily-ai/tavily-python': 'Tavily',
  'tavily-ai/tavily-mcp': 'Tavily',
  'exa-labs/exa-py': 'Exa',
  'exa-labs/exa-mcp-server': 'Exa',
  'jina-ai/reader': 'Jina Reader',
}

export function repoOf(url: string): string {
  const m = /github\.com\/([^/]+\/[^/]+)/.exec(url)
  return m ? m[1]! : ''
}

export function competitorOf(url: string): string {
  return COMPETITORS[repoOf(url)] ?? repoOf(url)
}

export function domainOf(website: string): string {
  try {
    return new URL(website).hostname.replace(/^www\./, '')
  } catch {
    return website
  }
}

export const runById = (id: string): RunInfo | undefined => (isLiveRun(id) ? liveRuns().find((r) => r.id === id) : snapshot.runs.find((r) => r.id === id))

/** Captured entries plus any live results stored on this server. Live entries keep their own run ids. */
export function allEntries(): OpportunityEntry[] {
  return [...snapshot.opportunities, ...liveEntries()]
}

/** Domains in benchmark order, then companies that only exist as live runs. */
function prospectDomains(): string[] {
  const base = benchmarkEntries().map((b) => b.opportunity.prospect.domain)
  const extra = liveEntries().map((e) => e.opportunity.prospect.domain).filter((d) => !base.includes(d))
  return [...base, ...new Set(extra)]
}

export function benchmarkEntries(): OpportunityEntry[] {
  return snapshot.opportunities.filter((e) => e.runId === 'benchmark')
}

export function followUpEntries(): OpportunityEntry[] {
  return snapshot.opportunities.filter((e) => e.runId !== 'benchmark')
}

/** The latest run per company, in the benchmark's order. Earlier runs stay available. */
export function latestEntries(): OpportunityEntry[] {
  return prospectDomains().map((d) => runsForDomain(d)[0]!)
}

/** All runs for one prospect, newest first. */
export function runsForDomain(domain: string): OpportunityEntry[] {
  return allEntries()
    .filter((e) => e.opportunity.prospect.domain === domain)
    .sort((a, b) => (runById(b.runId)!.capturedAt > runById(a.runId)!.capturedAt ? 1 : -1))
}

export const RECIPE_LABEL: Record<string, string> = {
  knowledge: 'Structured website knowledge',
  jobs: 'Job listing extraction',
  pricing: 'Product pricing intelligence',
}

export function labelForUseCase(o: Opportunity): string {
  const chosen = o.assessment?.businessRelevance.chosen
  if (!o.selection?.recipe) return 'No supported use case'
  if (chosen?.target === 'customer_site') return 'Agent knowledge from a customer website'
  if (chosen?.target === 'own_docs' || chosen?.target === 'own_site') return 'Knowledge from its own site'
  return RECIPE_LABEL[o.selection.recipe] ?? o.selection.recipe
}

export interface ProspectRow {
  domain: string
  name: string
  website: string
  industry: string
  oneLiner: string | null
  latestRun: string
  runs: Array<{ runId: string; label: string; state: string }>
  useCase: string
  technical: string
  relevance: string
  intent: string
  state: string
  stateNote: string
  /** Outreach status: drafts waiting for a person, or blocked. Never 'sent'. */
  outreach: string
  credits: { value: number | null; note: string }
  lastResearched: string
}

/**
 * One row per company. The latest run decides the row; earlier runs stay available and are never overwritten.
 * Credits are shown only where the dashboard confirms them per run. Benchmark captures were made in shared
 * batches, so their cost cannot be attributed to one company.
 */
export function prospectRows(): ProspectRow[] {
  return prospectDomains().map((domain) => {
    const runs = runsForDomain(domain)
    const latest = runs[0]!
    const o = latest.opportunity
    const c = snapshot.companies[domain]
    const a = o.assessment
    const confirmed = latest.runId === 'rezora-customer-site'
    const live = isLiveRun(latest.runId)
    return {
      domain,
      name: o.prospect.name ?? domain,
      website: o.prospect.website,
      industry: c ? 'AI assistant (YC tag)' : 'Not classified (live run)',
      oneLiner: c?.oneLiner ?? null,
      latestRun: latest.runId,
      runs: runs.map((r) => ({ runId: r.runId, label: runById(r.runId)!.label, state: r.opportunity.state })),
      useCase: labelForUseCase(o),
      technical: a?.technicalProof.status ?? 'NOT_RUN',
      relevance: a?.businessRelevance.level ?? 'none',
      intent: a?.buyingIntent.level ?? 'none',
      state: o.state,
      stateNote: o.rejection?.explanation ?? o.proof?.summary ?? '',
      outreach: o.outreach?.eligible ? `${o.outreach.drafts.length} drafts · unsent` : 'Blocked',
      credits: live
        ? { value: null, note: 'Live run: see Credits for the ledger recorded by this server' }
        : confirmed
        ? { value: snapshot.credits.phase2d.totals.actual, note: 'Dashboard-confirmed for this run (1 map + 5 scrapes)' }
        : { value: null, note: 'Captured in shared Phase 2B batches; not attributable to one company' },
      lastResearched: runById(latest.runId)!.capturedAt,
    }
  })
}

export function entryForDomain(domain: string, runId?: string | null): OpportunityEntry | undefined {
  const runs = runsForDomain(domain)
  return (runId && runs.find((r) => r.runId === runId)) || runs[0]
}

/** Every number on the Overview, with where it comes from. */
export function overviewMetrics() {
  const bench = benchmarkEntries()
  const follow = followUpEntries()
  const all = snapshot.opportunities
  const m = snapshot.modeA
  const painSignals = m.signals.filter((s) => s.assessment.buyingIntent.level !== 'none').length
  return {
    prospects: { value: new Set(all.map((e) => e.opportunity.prospect.domain)).size, detail: `${all.length} research runs: ${bench.length} benchmark, ${follow.length} follow-up` },
    signals: { value: m.listed, detail: `${painSignals} with real pain, ${m.counts.qualified} qualified to switch` },
    verified: { value: all.filter((e) => e.opportunity.proof?.status === 'VERIFIED').length, detail: `${bench.filter((e) => e.opportunity.proof?.status === 'VERIFIED').length} in the original benchmark` },
    ready: { value: all.filter((e) => e.opportunity.state === 'READY_FOR_REVIEW').length, detail: 'Waiting for a person' },
    rejected: { value: all.filter((e) => e.opportunity.state === 'REJECTED').length, detail: `Prospects; plus ${m.counts.rejected} competitor signals` },
    drafts: { value: all.reduce((n, e) => n + (e.opportunity.outreach?.drafts.length ?? 0), 0), detail: 'None sent' },
    credits: { value: snapshot.credits.balanceHistory.totalCredits, detail: 'Dashboard-confirmed, all phases' },
  }
}

/** Reasons opportunities were not pursued, counted across prospects and competitor signals. */
export function rejectionReasons(): Array<{ reason: string; count: number; where: string }> {
  const counts = new Map<string, { count: number; where: Set<string> }>()
  const add = (reason: string, where: string) => {
    const c = counts.get(reason) ?? { count: 0, where: new Set<string>() }
    c.count++
    c.where.add(where)
    counts.set(reason, c)
  }
  for (const e of benchmarkEntries()) {
    const o = e.opportunity
    if (o.state === 'REJECTED') add('No supported use case on the company’s site', 'Prospects')
    if (o.state === 'PARTIAL') add('Too few verified records for a sample (fewer than 3)', 'Prospects')
    if (o.rejection?.reason === 'needs_customer_sample') add('Relevant proof needs a customer website', 'Prospects')
  }
  const buckets: Array<[RegExp, string]> = [
    [/fix is already in progress/i, 'Competitor fix already in progress'],
    [/names no company/i, 'Author\u2019s public profile names no company'],
    [/self-hosted/i, 'Self-hosted deployment, not a buying decision'],
    [/No public page/i, 'No public page in the report to re-test'],
    [/No activity|closed/i, 'Stale or closed'],
  ]
  for (const s of snapshot.modeA.signals) {
    const hit = new Set<string>()
    for (const r of s.reasons) for (const [re, label] of buckets) if (re.test(r)) hit.add(label)
    for (const h of hit) add(h, 'Competitor signals')
  }
  return [...counts].map(([reason, v]) => ({ reason, count: v.count, where: [...v.where].join(', ') })).sort((a, b) => b.count - a.count)
}

export const STATE_LABEL: Record<string, string> = {
  DISCOVERED: 'Discovered',
  RESEARCHING: 'Researching',
  RECIPE_SELECTED: 'Waiting for input',
  PROOF_RUNNING: 'Proof running',
  VERIFIED: 'Verified',
  READY_FOR_REVIEW: 'Ready for review',
  PARTIAL: 'Partial evidence',
  REJECTED: 'Rejected',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence',
  ERROR: 'Error',
}

export function stateTone(state: string): 'ok' | 'warn' | 'bad' | 'neutral' | 'accent' {
  if (state === 'READY_FOR_REVIEW' || state === 'VERIFIED') return 'ok'
  if (state === 'PARTIAL' || state === 'INSUFFICIENT_EVIDENCE' || state === 'RECIPE_SELECTED') return 'warn'
  if (state === 'REJECTED' || state === 'ERROR') return 'bad'
  return 'neutral'
}

export const CATEGORY_LABEL: Record<string, string> = {
  A_explicit_switching_intent: 'Explicit switching intent',
  B_active_technical_pain: 'Technical frustration',
  C_commercial_friction: 'Pricing or cost concern',
  D_potential_fit: 'Potential fit only',
  E_insufficient_evidence: 'Insufficient evidence',
}

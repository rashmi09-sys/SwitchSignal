import { z } from 'zod'
import type { CreditSummary, IllustrativeSample, Opportunity, OpportunityAssessment, ProofPage, QueueMetrics } from '../../types/index.ts'
import type { AgentDemo } from '../agent/answer.ts'
import { assessModeA, type CompetitorOpportunity, type ModeAAssessment, type ModeARun } from '../signals/modeA.ts'
import { publicView } from '../proof/page.ts'

/**
 * Backend contracts for the Phase 2 frontend. Route handlers validate input with these schemas and return
 * these views. Views drop internal fields (request bodies, raw captures, ledger events) so nothing private
 * reaches a browser. See docs/API_CONTRACT.md for the routes.
 */

// ---------- Requests ----------

export const RunProspectRequest = z.object({ url: z.string().min(3).max(300) })
export const ImportCsvRequest = z.object({ csv: z.string().min(1).max(2_000_000), source: z.string().min(2).max(200) })
export const RunQueueRequest = z.object({ limit: z.number().int().min(1).max(10).default(3) })
export const ApproveProofRequest = z.object({ by: z.string().trim().min(2).max(100) })
export const RunCompetitorsRequest = z.object({
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'owner/repo'),
  query: z.string().max(100).default(''),
  maxIssues: z.number().int().min(1).max(10).default(3),
})
export const YcOssImportRequest = z.object({ tag: z.string().regex(/^[a-z0-9-]+$/), limit: z.number().int().min(1).max(50).default(10) })

// ---------- Views ----------

export interface CheckView {
  id: string
  passed: boolean
  detail: string
}

export interface OpportunityView {
  id: string
  company: { name: string | null; domain: string; website: string; source: string; rank: number | null }
  state: Opportunity['state']
  timeline: Array<{ state: Opportunity['state']; at: string; note: string }>
  useCase: { recipe: string | null; rationale: string | null; evidence: string[] }
  proof: null | {
    status: string
    summary: string
    rowCount: number
    preview: Array<Record<string, unknown>>
    checks: CheckView[]
    dropped: Array<{ row: number; check: string; detail: string }>
    sources: Array<{ url: string; capturedAt: string }>
    credits: CreditSummary
    /** Phase 2D, additive. Non-null for illustrative customer-site samples. */
    illustrative: IllustrativeSample | null
    agentDemo: AgentDemo | null
  }
  rejection: { reason: string; explanation: string } | null
  outreach: null | { eligible: boolean; reason: string; drafts: Array<{ channel: string; subject: string | null; body: string; checks: CheckView[] }> }
  score: null | { total: number; eligible: boolean; dimensions: Array<{ id: string; score: number; max: number; why: string }> }
  explanation: Opportunity['explanation']
  proofPageToken: string | null
  /** Proof execution history: each Olostep operation the proof ran, without raw request bodies. */
  executions: Array<{ method: 'GET' | 'POST'; endpoint: string; target: string | null }>
  /** Added in Phase 2C. Three separate answers; there is deliberately no combined score. Null on older records. */
  assessment: OpportunityAssessment | null
}

export function toOpportunityView(o: Opportunity): OpportunityView {
  return {
    id: o.id,
    company: { name: o.prospect.name, domain: o.prospect.domain, website: o.prospect.website, source: o.prospect.discoverySource, rank: o.prospect.listingRank },
    state: o.state,
    timeline: o.history,
    useCase: { recipe: o.selection?.recipe ?? null, rationale: o.selection?.rationale ?? null, evidence: o.research?.evidence ?? [] },
    proof: o.proof && {
      status: o.proof.status,
      summary: o.proof.summary,
      rowCount: o.proof.rows.length,
      preview: (o.proof.rows as unknown as Array<Record<string, unknown>>).slice(0, 5),
      checks: o.proof.checks,
      dropped: o.proof.droppedRows,
      sources: o.proof.sources.map(({ url, capturedAt }) => ({ url, capturedAt })),
      credits: o.proof.credits,
      illustrative: o.proof.illustrative ?? null,
      agentDemo: o.proof.agentDemo ?? null,
    },
    rejection: o.rejection,
    outreach: o.outreach && {
      eligible: o.outreach.eligible,
      reason: o.outreach.reason,
      drafts: o.outreach.drafts.map((d) => ({ channel: d.channel, subject: d.subject, body: d.body, checks: d.validation })),
    },
    score: o.score && { total: o.score.total, eligible: o.score.eligible, dimensions: o.score.dimensions },
    explanation: o.explanation,
    proofPageToken: o.proofPageToken,
    executions: (o.proof?.requests ?? []).map((r) => {
      const b = (r.body ?? {}) as { url_to_scrape?: string; url?: string }
      return { method: r.method, endpoint: r.path, target: b.url_to_scrape ?? b.url ?? null }
    }),
    assessment: o.assessment ?? null,
  }
}

export interface QueueView {
  metrics: QueueMetrics
  items: Array<Pick<OpportunityView, 'id' | 'company' | 'state' | 'score' | 'rejection' | 'proofPageToken'> & { summary: string; assessment?: { technicalProof: string; businessRelevance: string; buyingIntent: string } | null }>
}

export function toQueueView(metrics: QueueMetrics, ranked: Opportunity[]): QueueView {
  return {
    metrics,
    items: ranked.map((o) => {
      const v = toOpportunityView(o)
      return { id: v.id, company: v.company, state: v.state, score: v.score, rejection: v.rejection, proofPageToken: v.proofPageToken, summary: o.rejection?.explanation ?? o.proof?.summary ?? o.state, assessment: o.assessment ? { technicalProof: o.assessment.technicalProof.status, businessRelevance: o.assessment.businessRelevance.level, buyingIntent: o.assessment.buyingIntent.level } : null }
    }),
  }
}

export interface CompetitorSignalView {
  issue: { number: number; title: string; url: string; author: string; openedAt: string | null; updatedAt: string | null }
  category: string | null
  observation: string | null
  interpretation: string | null
  action: string | null
  selfHosted: boolean | null
  linkedFixes: string[]
  company: { name: string | null; evidence: string | null; confidence: string }
  retest: null | { ran: string | null; outcome: string; observed: string | null; limitations: string[] }
  decision: CompetitorOpportunity['decision']
  reasons: string[]
  outreachAllowed: boolean
  /** Added in Phase 2C. */
  assessment: ModeAAssessment
}

export interface CompetitorRunView {
  competitorRepo: string
  query: string
  listUrl: string
  startedAt: string
  finishedAt: string
  totalMatching: number | null
  counts: ModeARun['counts']
  signals: CompetitorSignalView[]
  notes: string[]
}

export function toCompetitorRunView(run: ModeARun): CompetitorRunView {
  return {
    competitorRepo: run.competitorRepo,
    query: run.query,
    listUrl: run.listUrl,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    totalMatching: run.totalMatching,
    counts: run.counts,
    notes: run.notes,
    signals: run.examined.map((r) => ({
      issue: { number: r.issue.number, title: r.issue.title, url: r.issue.url, author: r.issue.author, openedAt: r.issue.openedAt, updatedAt: r.issue.updatedAt },
      category: r.signal?.category ?? null,
      observation: r.signal?.observation ?? null,
      interpretation: r.signal?.interpretation ?? null,
      action: r.signal?.action ?? null,
      selfHosted: r.page?.selfHosted ?? null,
      linkedFixes: r.page?.linkedPullRequests ?? [],
      company: { name: r.profile?.company ?? null, evidence: r.profile?.companyEvidence ?? null, confidence: r.signal?.identityConfidence ?? 'none' },
      retest: r.test && { ran: r.test.ourTest, outcome: r.test.outcome, observed: r.test.observedResult, limitations: r.test.limitations },
      decision: r.decision,
      reasons: r.reasons,
      outreachAllowed: r.outreachAllowed,
      assessment: r.assessment ?? assessModeA(r),
    })),
  }
}

/** Public proof page response. Drafts and revoked pages are 404, exactly like publicView. */
export function toPublicProof(page: ProofPage | undefined): { status: 200; body: ProofPage['content'] & { token: string; approvedAt: string | null } } | { status: 404 } {
  const v = publicView(page)
  return v.status === 200 ? { status: 200, body: { ...v.page.content, token: v.page.token, approvedAt: v.page.approvedAt } } : { status: 404 }
}

export interface CreditsView {
  /** From GET /user/credits/info when the REST API is reachable; otherwise null with the reason. */
  account: { remaining: number; asOf: string } | { remaining: null; reason: string }
  session: CreditSummary
}

// ---------- Dashboard ----------

export interface DashboardView {
  prospects: { total: number; verified: number; partial: number; rejected: number; insufficient: number; errors: number; readyForReview: number; outreachDrafts: number }
  signals: { listed: number; screenedOut: number; examined: number; qualified: number; reviewOnly: number; rejected: number; byCompetitor: Record<string, { listed: number; examined: number; qualified: number }> }
  rejectionReasons: Array<{ reason: string; count: number }>
  credits: { session: CreditSummary; account: CreditsView['account'] }
}

export function toDashboardView(opps: Opportunity[], run: { screened: Array<{ issue: { url: string } }>; examined: CompetitorOpportunity[]; counts: { listed: number; screenedOut: number; examined: number; qualified: number; reviewOnly: number; rejected: number } } | null, credits: DashboardView['credits']): DashboardView {
  const st = (s: Opportunity['state']) => opps.filter((o) => o.state === s).length
  const reasons = new Map<string, number>()
  for (const o of opps) if (o.rejection) reasons.set(o.rejection.reason, (reasons.get(o.rejection.reason) ?? 0) + 1)
  const byCompetitor: DashboardView['signals']['byCompetitor'] = {}
  const repoOf = (u: string) => u.replace('https://github.com/', '').split('/').slice(0, 2).join('/')
  for (const s of run?.screened ?? []) {
    const k = repoOf(s.issue.url)
    byCompetitor[k] ??= { listed: 0, examined: 0, qualified: 0 }
    byCompetitor[k].listed++
  }
  for (const e of run?.examined ?? []) {
    const k = repoOf(e.issue.url)
    byCompetitor[k] ??= { listed: 0, examined: 0, qualified: 0 }
    byCompetitor[k].examined++
    if (e.decision === 'QUALIFIED') byCompetitor[k].qualified++
  }
  return {
    prospects: {
      total: opps.length,
      verified: opps.filter((o) => o.proof?.status === 'VERIFIED').length,
      partial: st('PARTIAL'),
      rejected: st('REJECTED'),
      insufficient: st('INSUFFICIENT_EVIDENCE'),
      errors: st('ERROR'),
      readyForReview: st('READY_FOR_REVIEW'),
      outreachDrafts: opps.reduce((n, o) => n + (o.outreach?.drafts.length ?? 0), 0),
    },
    signals: { listed: run?.counts.listed ?? 0, screenedOut: run?.counts.screenedOut ?? 0, examined: run?.counts.examined ?? 0, qualified: run?.counts.qualified ?? 0, reviewOnly: run?.counts.reviewOnly ?? 0, rejected: run?.counts.rejected ?? 0, byCompetitor },
    rejectionReasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    credits,
  }
}

/** Proof page as the team sees it before approval (internal). The public route stays 404 until approved. */
export function toProofDraftView(page: ProofPage | undefined): (ProofPage['content'] & { token: string; status: ProofPage['status'] }) | null {
  return page ? { ...page.content, token: page.token, status: page.status } : null
}

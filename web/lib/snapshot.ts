import raw from '@/data/snapshot.json'
import type { Opportunity, ProofPage, RecipeId, CheckResult, RowIssue, ProofStatus } from '../../src/types/index.ts'
import type { OpportunityView, CompetitorRunView, CompetitorSignalView } from '../../src/lib/api/contracts.ts'

/**
 * Captured-demo data. Built by scripts/build-web-snapshot.ts from the Olostep responses captured on 12 Dec 2026,
 * replayed through the SwitchSignal engine. Server-only: pages pass the parts they need to client components.
 */

export interface RunInfo {
  /** 'benchmark', 'rezora-customer-site', or 'live:<opportunity id>' for live runs. */
  id: string
  label: string
  kind: 'benchmark' | 'follow-up' | 'live'
  capturedAt: string
  description: string
  selectionRule: string | null
}

export interface OpportunityEntry {
  key: string
  runId: RunInfo['id']
  opportunity: Opportunity
  view: OpportunityView
}

export interface RecipeRun {
  id: string
  title: string
  recipe: RecipeId
  note: string
  status: ProofStatus
  summary: string
  rowsTotal: number
  candidates: number
  rows: Array<Record<string, unknown>>
  dropped: RowIssue[]
  checks: CheckResult[]
  sources: string[]
  requests: number
  provenance: string[]
}

export interface RequestLogRow {
  id: string
  method: string
  path: string
  status: number
  latencySeconds: number
  time: string
  phase: string
  context: string
  what: string
}

export interface PhaseBalance {
  phase: string
  after: number
  credits: number
  requests: number
  duplicateCredits: number
  unexplained: number
}

export interface Snapshot {
  schema: number
  builtFrom: { engineCommit: string | null; fixtures: string; note: string }
  disclosure: string
  runs: RunInfo[]
  companies: Record<string, { name: string; website: string; oneLiner: string | null; batch: string | null; teamSize: number | null; ycUrl: string | null; launchedAt: string | null }>
  opportunities: OpportunityEntry[]
  proofPages: Record<string, { page: ProofPage; key: string }>
  ownDocs: { opportunity: Opportunity; view: OpportunityView }
  recipeRuns: RecipeRun[]
  modeA: CompetitorRunView & {
    listed: number
    screenedOut: number
    searches: Array<{ repo: string; query: string; listUrl: string; totalMatching: number | null; listed: number }>
    screened: Array<{ url: string; title: string; number: number; updatedAt: string | null; examined: boolean; reason: string | null }>
  }
  credits: {
    phase2d: { approved: number; dashboard: { before: number; after: number }; requests: Array<{ id: string; what: string; estimated: number }>; totals: { requests: number; estimated: number; actual: number; unexplainedPerRequest: number; explanation: string } }
    totals: { requests: number; actual: number; duplicateCredits: number; explanation: string }
    requests: Array<{ what: string; requests: number; estimated: number; duplicate?: boolean }>
    lessons: string[]
    balanceHistory: { note: string; start: { balance: number; source: string }; phases: PhaseBalance[]; totalCredits: number; pendingBatches: number }
  }
  requestLog: { source: string; requests: RequestLogRow[] }
  estimates: { perProspect: Record<string, { credits: number; basis: string }>; perCall: Record<string, { credits: number | null; basis: string }> }
  demoQuestions: Record<string, { answerable: string[]; unsupported: string }>
  /** Further yc-oss candidates from the same 12 Dec capture, by the same rule. Not researched. */
  directory?: { source: string; capturedAt: string; rows: Array<{ name: string; website: string | null; domain: string | null; oneLiner: string | null; batch: string | null; status: string | null; ycUrl: string | null }> }
  candidates?: Array<{ rank: number; name: string; website: string; domain: string; oneLiner: string | null; batch: string | null }>
}

export type { CompetitorSignalView, OpportunityView }

export const snapshot = raw as unknown as Snapshot

import type { CheckResult, ProofStatus, RecipeId, RecipeRow, RowIssue, SourceCapture } from '../../types/index.ts'
import type { OlostepClient } from '../olostep/client.ts'

export interface CollectContext {
  client: OlostepClient
  prospectId: string
  targets: string[]
  now: () => Date
  /**
   * 'customer_site': a business website (not documentation). targets[0] is the site root; any further targets are
   * pages a person chose, captured first. Remaining slots are filled from the site map, preferring pages that hold
   * the business's own facts (services, FAQ, how it works, contact).
   */
  purpose?: 'docs' | 'customer_site'
}

export interface Collected {
  captures: SourceCapture[]
  requests: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }>
  /** Non-fatal problems while collecting, e.g. one page failed to scrape. */
  notes: string[]
}

export interface Verified<R extends RecipeRow> {
  status: ProofStatus
  rows: R[]
  dropped: RowIssue[]
  checks: CheckResult[]
  summary: string
}

export interface Recipe<R extends RecipeRow> {
  id: RecipeId
  label: string
  /** Who this sample is for. Shown on proof pages. */
  audience: string
  /** One-line description of the sample work, used in outreach. */
  sampleWork: string
  /** Calls Olostep. The only impure step. */
  collect(ctx: CollectContext): Promise<Collected>
  /** Pure: captures in, candidate rows out. */
  extract(captures: SourceCapture[], purpose?: CollectContext['purpose']): R[]
  /** Pure and independent of extract's internals: re-checks every row against its source. */
  verify(candidates: R[], captures: SourceCapture[], purpose?: CollectContext['purpose']): Verified<R>
  columns: string[]
}

export const MIN_ROWS = 3
export const MAX_ROWS = 10

export function statusFor(valid: number, candidates: number, reachable: boolean): ProofStatus {
  if (!reachable) return 'FAILED'
  if (candidates === 0) return 'INSUFFICIENT_EVIDENCE'
  if (valid >= MIN_ROWS) return 'VERIFIED'
  if (valid > 0) return 'PARTIAL'
  return 'FAILED'
}

export function captureFor(captures: SourceCapture[], url: string): SourceCapture | undefined {
  return captures.find((c) => c.url === url)
}

export function validCapture(c: SourceCapture | undefined): c is SourceCapture {
  return !!c && Number.isFinite(Date.parse(c.capturedAt)) && (c.statusCode === null || (c.statusCode >= 200 && c.statusCode < 300)) && !!(c.html || c.markdown)
}

export function commonChecks(captures: SourceCapture[], valid: number, candidates: number): CheckResult[] {
  const reachable = captures.filter(validCapture)
  return [
    { id: 'sources_captured', passed: reachable.length > 0, detail: `${reachable.length} of ${captures.length} source pages captured with a timestamp` },
    { id: 'min_rows', passed: valid >= MIN_ROWS, detail: `${valid} verified rows of ${candidates} extracted (minimum ${MIN_ROWS})` },
  ]
}

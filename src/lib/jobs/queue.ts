import type { QueueEntry, QueueMetrics, RecipeId } from '../../types/index.ts'
import { parseCsv } from '../csv/csv.ts'
import { summarize } from '../credits/ledger.ts'
import { makeProspect, runProspect, type PipelineDeps } from '../pipeline/prospect.ts'
import { rank } from '../scoring/rank.ts'
import type { Store } from '../storage/store.ts'

export interface ImportResult {
  added: number
  duplicates: Array<{ row: number; domain: string }>
  invalid: Array<{ row: number; value: string; reason: string }>
}

/**
 * Import a CSV of company domains. Accepts a header with "domain", "website" or "url"
 * (optional "name" and "rank"), or a single column of domains. Keeps the first of each domain.
 */
export function importCsv(store: Store, csvText: string, source: string, now = new Date()): ImportResult {
  const rows = parseCsv(csvText)
  const queue = store.loadQueue()
  const known = new Set(queue.map((q) => q.prospect.domain))
  const result: ImportResult = { added: 0, duplicates: [], invalid: [] }
  if (!rows.length) return result
  const header = rows[0]!.map((h) => h.trim().toLowerCase())
  const urlCol = header.findIndex((h) => ['domain', 'website', 'url', 'homepage'].includes(h))
  const hasHeader = urlCol >= 0
  const col = hasHeader ? urlCol : 0
  const nameCol = header.indexOf('name')
  const rankCol = header.indexOf('rank')
  rows.slice(hasHeader ? 1 : 0).forEach((r, i) => {
    const rowNo = i + (hasHeader ? 2 : 1)
    const value = (r[col] ?? '').trim()
    const rankVal = hasHeader && rankCol >= 0 ? Number(r[rankCol]) : NaN
    const p = makeProspect(value, `${source} row ${rowNo}`, Number.isFinite(rankVal) ? rankVal : null, hasHeader && nameCol >= 0 ? (r[nameCol]?.trim() || null) : null, now)
    if ('error' in p) return void result.invalid.push({ row: rowNo, value, reason: p.error })
    if (known.has(p.domain)) return void result.duplicates.push({ row: rowNo, domain: p.domain })
    known.add(p.domain)
    queue.push({ prospect: p, status: 'pending', opportunityId: null, note: null })
    result.added++
  })
  store.saveQueue(queue)
  return result
}

/**
 * Process up to `limit` pending entries, saving after each one so a crash or a serverless timeout
 * resumes where it stopped. Stops early when credits run out.
 */
export async function runQueue(deps: PipelineDeps, limit: number, onProgress?: (e: QueueEntry, i: number) => void): Promise<{ processed: number; stoppedReason: string | null }> {
  const queue = deps.store.loadQueue()
  let processed = 0
  for (const entry of queue) {
    if (processed >= limit) break
    if (entry.status !== 'pending') continue
    const o = await runProspect(entry.prospect, deps)
    entry.opportunityId = o.id
    if (o.state === 'ERROR' && o.rejection?.reason === 'credit_limit_reached') {
      entry.status = 'pending'
      entry.note = o.rejection.explanation
      deps.store.saveQueue(queue)
      return { processed, stoppedReason: o.rejection.explanation }
    }
    entry.status = o.state === 'ERROR' ? 'error' : o.proof ? 'done' : 'skipped'
    entry.note = o.rejection?.explanation ?? o.state
    deps.store.saveQueue(queue)
    processed++
    onProgress?.(entry, processed)
  }
  return { processed, stoppedReason: null }
}

/** Metrics computed only from stored records. Unknown costs stay unknown. */
export function queueMetrics(store: Store, duplicatesRemoved = 0): QueueMetrics {
  const queue = store.loadQueue()
  const ids = new Set(queue.map((q) => q.opportunityId).filter(Boolean))
  const opps = store.listOpportunities().filter((o) => ids.has(o.id))
  const recipeCounts: Record<RecipeId, number> = { knowledge: 0, jobs: 0, pricing: 0 }
  for (const o of opps) if (o.proof) recipeCounts[o.proof.recipe]++
  const pids = new Set(opps.map((o) => o.prospect.id))
  const events = store.creditEvents().filter((e) => e.prospectId && pids.has(e.prospectId))
  const credits = summarize(events)
  const verified = opps.filter((o) => o.proof?.status === 'VERIFIED').length
  const qualified = opps.filter((o) => o.state === 'READY_FOR_REVIEW').length
  const total = credits.actual + credits.estimatedUnreported
  const times = opps.flatMap((o) => o.history.map((h) => Date.parse(h.at)))
  return {
    discovered: queue.length + duplicatesRemoved,
    unique: queue.length,
    duplicatesRemoved,
    researched: opps.filter((o) => o.research).length,
    proofAttempted: opps.filter((o) => o.proof).length,
    proofVerified: verified,
    proofPartial: opps.filter((o) => o.proof?.status === 'PARTIAL').length,
    proofFailed: opps.filter((o) => o.proof && ['FAILED', 'INSUFFICIENT_EVIDENCE'].includes(o.proof.status)).length,
    skipped: queue.filter((q) => q.status === 'skipped').length,
    qualified,
    outreachDrafts: opps.reduce((n, o) => n + (o.outreach?.drafts.length ?? 0), 0),
    recipeCounts,
    credits,
    creditsPerVerifiedProof: credits.complete && verified > 0 ? +(total / verified).toFixed(2) : null,
    creditsPerQualifiedOpportunity: credits.complete && qualified > 0 ? +(total / qualified).toFixed(2) : null,
    executionMs: times.length ? Math.max(...times) - Math.min(...times) : 0,
  }
}

export function rankedQueue(store: Store) {
  const ids = new Set(store.loadQueue().map((q) => q.opportunityId).filter(Boolean))
  return rank(store.listOpportunities().filter((o) => ids.has(o.id)))
}

import type { CreditEvent, CreditSummary } from '../../types/index.ts'

/**
 * Estimates used only before a call, for budget checks. Olostep's credits_consumed is authoritative.
 * Sources: docs.olostep.com and Olostep pricing comparisons, checked 2026-12-12.
 */
export const CREDIT_ESTIMATES: Record<string, { credits: number | null; basis: string }> = {
  'POST scrapes': { credits: 1, basis: 'Olostep: a scrape costs 1 credit (more with parsers or LLM extraction)' },
  'POST maps': { credits: 1, basis: 'Not documented. Assumed 1 until a live call reports credits_consumed' },
  'POST batches': { credits: null, basis: 'About 1 credit per URL. Multiplied by item count at call time' },
  'GET batches': { credits: 0, basis: 'Status polling. Assumed free, not documented' },
  'GET retrieve': { credits: 0, basis: 'Retrieving stored content. Assumed free, not documented' },
  'GET user/credits/info': { credits: 0, basis: 'Account information. Assumed free' },
  'POST answers': { credits: 20, basis: 'Olostep docs: 20 credits per Answers request' },
  'POST searches': { credits: 5, basis: 'Olostep: search returns links for 5 credits' },
}

export function estimateFor(method: 'GET' | 'POST', path: string, body?: unknown): { credits: number | null; basis: string } {
  const segs = path.split('?')[0]!.split('/').filter(Boolean)
  const root = segs[0] === 'v1' ? segs.slice(1) : segs
  const key = `${method} ${root[0] === 'user' ? root.join('/') : root[0]}`
  const known = CREDIT_ESTIMATES[key]
  if (key === 'POST batches') {
    const items = (body as { items?: unknown[] } | undefined)?.items
    return Array.isArray(items)
      ? { credits: items.length, basis: `About 1 credit per URL x ${items.length} URLs` }
      : { credits: null, basis: 'Batch without items' }
  }
  if (key === 'POST scrapes' && body && typeof body === 'object' && 'llm_extract' in body) {
    return { credits: 20, basis: 'Scrape with LLM extraction: 20 credits' }
  }
  return known ?? { credits: null, basis: 'No estimate for this endpoint' }
}

export interface BudgetConfig {
  maxPerRun: number
  maxPerProspect: number
}

export function budgetFromEnv(env: NodeJS.ProcessEnv = process.env): BudgetConfig {
  const num = (v: string | undefined, d: number) => {
    const n = Number(v)
    return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? n : d
  }
  return {
    maxPerRun: num(env.SWITCHSIGNAL_MAX_CREDITS_PER_RUN, 60),
    maxPerProspect: num(env.SWITCHSIGNAL_MAX_CREDITS_PER_PROSPECT, 25),
  }
}

/**
 * Tracks every Olostep call as a financial operation.
 * For budget enforcement an unreported cost counts at its estimate, and an unknown cost
 * blocks further spending in that scope until a person raises the limit.
 */
export class CreditLedger {
  readonly events: CreditEvent[] = []
  halted: string | null = null
  readonly budget: BudgetConfig
  private readonly sink: ((e: CreditEvent) => void) | null

  constructor(budget: BudgetConfig, sink: ((e: CreditEvent) => void) | null = null) {
    this.budget = budget
    this.sink = sink
  }

  record(event: CreditEvent): void {
    this.events.push(event)
    this.sink?.(event)
  }

  halt(reason: string): void {
    this.halted = reason
  }

  /** Credits committed for budget purposes: actual when known, otherwise the estimate. */
  committed(prospectId?: string | null): { credits: number; hasUnknown: boolean } {
    let credits = 0
    let hasUnknown = false
    for (const e of this.events) {
      if (prospectId !== undefined && e.prospectId !== prospectId) continue
      if (!billable(e)) continue
      if (e.actualCredits !== null) credits += e.actualCredits
      else if (e.estimatedCredits !== null) credits += e.estimatedCredits
      else hasUnknown = true
    }
    return { credits, hasUnknown }
  }

  /** Returns a refusal reason, or null when the call may proceed. */
  canSpend(estimate: number | null, prospectId: string | null): string | null {
    if (this.halted) return `Spending halted: ${this.halted}`
    if (estimate === 0) return null
    if (estimate === null) return 'Refusing a call with no cost estimate. Add an estimate before spending.'
    const run = this.committed()
    if (run.hasUnknown) return 'A previous call in this run has an unknown cost. Refusing further spend.'
    if (run.credits + estimate > this.budget.maxPerRun)
      return `Run budget: ${run.credits} committed + ${estimate} estimated would exceed ${this.budget.maxPerRun}`
    if (prospectId) {
      const p = this.committed(prospectId)
      if (p.credits + estimate > this.budget.maxPerProspect)
        return `Prospect budget: ${p.credits} committed + ${estimate} estimated would exceed ${this.budget.maxPerProspect}`
    }
    return null
  }

  summary(filter?: (e: CreditEvent) => boolean): CreditSummary {
    return summarize(filter ? this.events.filter(filter) : this.events)
  }
}

function billable(e: CreditEvent): boolean {
  // A request that never reached Olostep, or was served from cache, cannot have cost anything.
  return e.status !== 'refused_by_budget' && e.status !== 'cache_hit'
}

export function summarize(events: CreditEvent[]): CreditSummary {
  let actual = 0
  let estimatedUnreported = 0
  let unknownCalls = 0
  let calls = 0
  let cacheHits = 0
  for (const e of events) {
    if (e.status === 'cache_hit') {
      cacheHits++
      continue
    }
    if (!billable(e)) continue
    calls++
    if (e.actualCredits !== null) actual += e.actualCredits
    else if (e.estimatedCredits !== null && e.estimatedCredits > 0) estimatedUnreported += e.estimatedCredits
    else if (e.estimatedCredits === null) unknownCalls++
  }
  const unreportedBillable = events.some(
    (e) => billable(e) && e.actualCredits === null && e.estimatedCredits !== 0,
  )
  return { actual, estimatedUnreported, unknownCalls, calls, cacheHits, complete: !unreportedBillable }
}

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
  'POST searches': { credits: 15, basis: 'Olostep docs (searches/create): 15 base credits per search without scrape_options; billed 15 live on 2026-12-13' },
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
  // Olostep docs (searches/create): 15 base credits, plus per-page scrape credits with scrape_options; a people or
  // companies category search costs 40. Those variants have no bounded estimate here, so they are refused.
  if (key === 'POST searches' && body && typeof body === 'object' && ('scrape_options' in body || 'category' in body)) {
    return { credits: null, basis: 'Search with scrape_options or a people/companies category: cost not bounded here' }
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

export interface Reservation {
  id: number
  credits: number
  prospectId: string | null
}

/**
 * Tracks every Olostep call as a financial operation.
 *
 * Spending is reserve -> execute -> settle. reserve() checks the budget and records the hold in one
 * synchronous step, so concurrent requests cannot both pass a check that only one fits under.
 * Held reservations count against the budget until settled. On settlement the recorded event replaces
 * the hold: charged calls count at their actual cost (or estimate), ambiguous calls at their estimate,
 * and definite refusals count nothing.
 */
export class CreditLedger {
  readonly events: CreditEvent[] = []
  halted: string | null = null
  readonly budget: BudgetConfig
  private readonly sink: ((e: CreditEvent) => void) | null
  private readonly held = new Map<number, Reservation>()
  private nextId = 1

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

  get pendingReservations(): number {
    return this.held.size
  }

  /** Credits committed for budget purposes: settled events plus open reservations. */
  committed(prospectId?: string | null): { credits: number; hasUnknown: boolean } {
    let credits = 0
    let hasUnknown = false
    for (const e of this.events) {
      if (prospectId !== undefined && e.prospectId !== prospectId) continue
      const c = budgetCost(e)
      if (c === null) hasUnknown = true
      else credits += c
    }
    for (const r of this.held.values()) {
      if (prospectId !== undefined && r.prospectId !== prospectId) continue
      credits += r.credits
    }
    return { credits, hasUnknown }
  }

  /** Returns a refusal reason, or null when the call may proceed. Does not hold anything. */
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

  /** Atomically check the budget and hold the estimate. Must not be separated from the check by an await. */
  reserve(estimate: number | null, prospectId: string | null): { ok: true; reservation: Reservation } | { ok: false; reason: string } {
    const reason = this.canSpend(estimate, prospectId)
    if (reason) return { ok: false, reason }
    const reservation = { id: this.nextId++, credits: estimate ?? 0, prospectId }
    this.held.set(reservation.id, reservation)
    return { ok: true, reservation }
  }

  /** Release the hold. Call after recording the event(s) that describe what actually happened. */
  settle(reservation: Reservation): void {
    this.held.delete(reservation.id)
  }

  summary(filter?: (e: CreditEvent) => boolean): CreditSummary {
    return summarize(filter ? this.events.filter(filter) : this.events)
  }
}

/** What an event costs for budget purposes. null means unknown, which blocks further spending. */
function budgetCost(e: CreditEvent): number | null {
  if (e.outcome === 'not_charged' || e.outcome === 'not_sent') return 0
  if (e.actualCredits !== null) return e.actualCredits
  return e.estimatedCredits
}

export function summarize(events: CreditEvent[]): CreditSummary {
  let actual = 0
  let estimatedUnreported = 0
  let unknownCalls = 0
  let ambiguousCalls = 0
  let calls = 0
  let cacheHits = 0
  let complete = true
  for (const e of events) {
    if (e.status === 'cache_hit') {
      cacheHits++
      continue
    }
    if (e.outcome === 'not_sent') continue
    calls++
    if (e.outcome === 'not_charged') continue
    if (e.outcome === 'ambiguous') ambiguousCalls++
    if (e.actualCredits !== null) actual += e.actualCredits
    else if (e.estimatedCredits === null) {
      unknownCalls++
      complete = false
    } else if (e.estimatedCredits > 0) {
      estimatedUnreported += e.estimatedCredits
      complete = false
    }
  }
  return { actual, estimatedUnreported, unknownCalls, ambiguousCalls, calls, cacheHits, complete }
}

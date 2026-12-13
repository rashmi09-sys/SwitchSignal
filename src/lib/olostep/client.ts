import type { z } from 'zod'
import type { CreditEvent } from '../../types/index.ts'
import { CreditLedger, estimateFor } from '../credits/ledger.ts'
import { cacheKey, type ResponseCache } from '../storage/cache.ts'
import { OlostepError, classifyStatus } from './errors.ts'
import {
  batchItemsResponse,
  batchResponse,
  creditsInfoResponse,
  mapResponse,
  retrieveResponse,
  scrapeResponse,
  searchResponse,
  type MapResponse,
  type SearchResponse,
  type ScrapeResponse,
} from '../../schemas/olostep.ts'

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>

export interface ClientOptions {
  apiKey: string | undefined
  baseUrl?: string
  ledger: CreditLedger
  runId: string
  cache?: ResponseCache | null
  fetcher?: Fetcher
  timeoutMs?: number
  maxRetries?: number
  /** Injected so tests do not wait. */
  sleep?: (ms: number) => Promise<void>
}

export interface CallContext {
  prospectId?: string | null
  /** Skip the cache, e.g. for status polling. */
  noCache?: boolean
}

interface RequestSpec<T> {
  method: 'GET' | 'POST'
  path: string
  body?: unknown
  schema: z.ZodType<T>
  /** True when repeating the request cannot double-charge or double-act. */
  idempotent: boolean
}

export class OlostepClient {
  private readonly apiKey: string | undefined
  private readonly baseUrl: string
  readonly ledger: CreditLedger
  private readonly runId: string
  private readonly cache: ResponseCache | null
  private readonly fetcher: Fetcher
  private readonly timeoutMs: number
  private readonly maxRetries: number
  private readonly sleep: (ms: number) => Promise<void>

  constructor(o: ClientOptions) {
    this.apiKey = o.apiKey
    this.baseUrl = (o.baseUrl || 'https://api.olostep.com').replace(/\/+$/, '')
    this.ledger = o.ledger
    this.runId = o.runId
    this.cache = o.cache ?? null
    this.fetcher = o.fetcher ?? ((u, i) => fetch(u, i))
    this.timeoutMs = o.timeoutMs ?? 90_000
    this.maxRetries = o.maxRetries ?? 2
    this.sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
  }

  scrape(body: { url_to_scrape: string; formats: Array<'html' | 'markdown' | 'text' | 'json'>; [k: string]: unknown }, ctx: CallContext = {}): Promise<ScrapeResponse> {
    return this.request({ method: 'POST', path: 'v1/scrapes', body, schema: scrapeResponse, idempotent: false }, ctx)
  }

  /** Web search (POST /v1/searches). Charged like any other call: estimated, reserved and budgeted by the ledger. */
  search(body: { query: string; limit?: number }, ctx: CallContext = {}): Promise<SearchResponse> {
    return this.request({ method: 'POST', path: 'v1/searches', body, schema: searchResponse, idempotent: false }, { ...ctx, noCache: true })
  }

  map(body: { url: string; top_n?: number; include_urls?: string[]; exclude_urls?: string[]; search_query?: string; cursor?: string }, ctx: CallContext = {}): Promise<MapResponse> {
    return this.request({ method: 'POST', path: 'v1/maps', body, schema: mapResponse, idempotent: false }, ctx)
  }

  createBatch(body: { items: Array<{ custom_id: string; url: string }>; [k: string]: unknown }, ctx: CallContext = {}) {
    return this.request({ method: 'POST', path: 'v1/batches', body, schema: batchResponse, idempotent: false }, { ...ctx, noCache: true })
  }

  getBatch(id: string, ctx: CallContext = {}) {
    return this.request({ method: 'GET', path: `v1/batches/${encodeURIComponent(id)}`, schema: batchResponse, idempotent: true }, { ...ctx, noCache: true })
  }

  /** Pages through every item with the documented integer cursor. */
  async batchItems(id: string, ctx: CallContext = {}) {
    const items: z.infer<typeof batchItemsResponse>['items'] = []
    let cursor: string | number | null | undefined
    for (let page = 0; page < 1000; page++) {
      const q = cursor === undefined || cursor === null ? '' : `?cursor=${encodeURIComponent(String(cursor))}`
      const res = await this.request(
        { method: 'GET', path: `v1/batches/${encodeURIComponent(id)}/items${q}`, schema: batchItemsResponse, idempotent: true },
        { ...ctx, noCache: true },
      )
      items.push(...res.items)
      if (res.cursor === undefined || res.cursor === null || res.items.length === 0) return items
      cursor = res.cursor
    }
    throw new OlostepError('unexpected_schema', 'Batch item pagination did not terminate')
  }

  retrieve(retrieveId: string, formats: Array<'html' | 'markdown' | 'json'>, ctx: CallContext = {}) {
    const q = `retrieve_id=${encodeURIComponent(retrieveId)}` + formats.map((f) => `&formats=${f}`).join('')
    return this.request({ method: 'GET', path: `v1/retrieve?${q}`, schema: retrieveResponse, idempotent: true }, ctx)
  }

  creditsInfo() {
    return this.request({ method: 'GET', path: 'user/credits/info', schema: creditsInfoResponse, idempotent: true }, { noCache: true })
  }

  /** Polls until completed, failed or the deadline passes. Missing results are reported, not hidden. */
  async waitForBatch(id: string, { timeoutMs = 20 * 60_000, intervalMs = 10_000 } = {}, ctx: CallContext = {}) {
    const deadline = Date.now() + timeoutMs
    for (;;) {
      const b = await this.getBatch(id, ctx)
      if (b.status === 'completed') return b
      if (b.status === 'failed') throw new OlostepError('server_error', `Batch ${id} failed`)
      if (Date.now() + intervalMs > deadline) throw new OlostepError('timeout', `Batch ${id} still ${b.status} after ${timeoutMs} ms`)
      await this.sleep(intervalMs)
    }
  }

  private async request<T>(spec: RequestSpec<T>, ctx: CallContext): Promise<T> {
    const prospectId = ctx.prospectId ?? null
    const endpoint = spec.path.split('?')[0]!
    const { credits: estimate, basis } = estimateFor(spec.method, spec.path, spec.body)
    const base: Omit<CreditEvent, 'status' | 'durationMs' | 'actualCredits' | 'retryCount' | 'cache' | 'errorClass' | 'requestId' | 'outcome'> = {
      runId: this.runId,
      prospectId,
      method: spec.method,
      endpoint,
      requestedAt: new Date().toISOString(),
      estimatedCredits: estimate,
      estimateBasis: basis,
    }
    const key = cacheKey(spec.method, spec.path, spec.body)
    const useCache = this.cache && !ctx.noCache

    if (useCache) {
      const hit = this.cache!.get(key)
      if (hit !== undefined) {
        const parsed = spec.schema.safeParse(hit)
        if (parsed.success) {
          this.ledger.record({ ...base, status: 'cache_hit', durationMs: 0, actualCredits: null, retryCount: 0, cache: 'hit', errorClass: null, requestId: null, outcome: 'not_sent' })
          return parsed.data
        }
      }
    }

    if (!this.apiKey) throw new OlostepError('invalid_credentials', 'OLOSTEP_API_KEY is not set')
    // Check and hold in one synchronous step: no await between the budget check and the hold.
    const held = this.ledger.reserve(estimate, prospectId)
    if (!held.ok) {
      this.ledger.record({ ...base, status: 'refused_by_budget', durationMs: 0, actualCredits: null, retryCount: 0, cache: 'bypass', errorClass: 'budget_refused', requestId: null, outcome: 'not_sent' })
      throw new OlostepError(this.ledger.halted ? 'halted' : 'budget_refused', held.reason)
    }

    try {
      for (let attempt = 0; ; attempt++) {
        const started = Date.now()
        const outcome = await this.attempt(spec, endpoint)
        this.ledger.record({
          ...base,
          status: outcome.status,
          durationMs: Date.now() - started,
          actualCredits: outcome.actual,
          retryCount: attempt,
          cache: useCache ? 'miss' : 'bypass',
          errorClass: outcome.error?.errorClass ?? null,
          requestId: outcome.requestId,
          outcome: chargeOutcome(spec, outcome.status, outcome.error),
        })
        if (!outcome.error) {
          if (useCache) this.cache!.set(key, outcome.data)
          return outcome.data as T
        }
        const err = outcome.error
        if (err.errorClass === 'credits_exhausted') this.ledger.halt('Olostep returned 402. Confirm the credit allocation before spending again.')
        // 429 means Olostep did not process the request, and Olostep documents its 504 scrape poll timeout as safe to retry.
        const safeToRetry = err.retryable && (spec.idempotent || err.errorClass === 'rate_limited' || err.errorClass === 'timeout')
        if (!safeToRetry || attempt >= this.maxRetries) throw err
        await this.sleep(Math.min(30_000, 1000 * 2 ** (attempt + 1)))
      }
    } finally {
      // The recorded events now carry the cost (or the estimate, if ambiguous), so the hold can go.
      this.ledger.settle(held.reservation)
    }
  }

  /** One HTTP attempt. Never throws; returns the classified outcome. */
  private async attempt<T>(spec: RequestSpec<T>, endpoint: string): Promise<{ status: CreditEvent['status']; actual: number | null; requestId: string | null; data?: T; error?: OlostepError }> {
    let res: Response
    try {
      res = await this.fetcher(`${this.baseUrl}/${spec.path}`, {
        method: spec.method,
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        ...(spec.method === 'POST' ? { body: JSON.stringify(spec.body ?? {}) } : {}),
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
      // A chargeable POST that never answered may still have run. Never repeat it blindly.
      const error = spec.idempotent
        ? new OlostepError(timedOut ? 'timeout' : 'network', `${timedOut ? 'Timed out' : 'Network failure'} on ${spec.method} ${endpoint}`, null, true)
        : new OlostepError('ambiguous_outcome', `${spec.method} ${endpoint} got no response and may have run. Not retried.`)
      return { status: 'network_error', actual: null, requestId: null, error }
    }
    if (!res.ok) {
      let code: string | null = null
      try {
        const j = (await res.json()) as { error?: { code?: string }; code?: string }
        code = j?.error?.code ?? j?.code ?? null
      } catch {
        /* error bodies are optional */
      }
      let error = classifyStatus(res.status, code)
      // A 5xx on a chargeable POST is ambiguous: the work may have happened.
      if (error.errorClass === 'server_error' && !spec.idempotent) error = new OlostepError('ambiguous_outcome', `${error.message}. Not retried because it may have run.`, res.status)
      return { status: res.status, actual: null, requestId: null, error }
    }
    const text = await res.text().catch(() => '')
    if (!text.trim()) return { status: res.status, actual: null, requestId: null, error: new OlostepError('empty_response', `Empty response from ${spec.method} ${endpoint}`, res.status) }
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch {
      return { status: res.status, actual: null, requestId: null, error: new OlostepError('malformed_response', `Non-JSON response from ${spec.method} ${endpoint}`, res.status) }
    }
    const cc = (json as { credits_consumed?: unknown })?.credits_consumed
    const actual = typeof cc === 'number' && Number.isFinite(cc) ? cc : null
    const id = (json as { id?: unknown })?.id
    const requestId = typeof id === 'string' ? id : null
    const parsed = spec.schema.safeParse(json)
    if (!parsed.success) {
      const why = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || '(root)'} ${i.message}`).join('; ')
      // The request succeeded and may have been charged, so keep the reported cost.
      return { status: res.status, actual, requestId, error: new OlostepError('unexpected_schema', `Unexpected response shape from ${spec.method} ${endpoint}: ${why}`, res.status) }
    }
    return { status: res.status, actual, requestId, data: parsed.data }
  }
}

/**
 * Whether an attempt can have been billed. Assumption, from Olostep's billing of successful requests:
 * 4xx answers (including 402 and 429) and failed GETs are not billed; a chargeable POST with no answer or
 * a 5xx may have run, so it is ambiguous and keeps its estimate.
 */
function chargeOutcome(spec: { method: 'GET' | 'POST'; idempotent: boolean }, status: CreditEvent['status'], error: OlostepError | undefined): CreditEvent['outcome'] {
  if (!error) return 'charged'
  if (error.errorClass === 'ambiguous_outcome') return 'ambiguous'
  if (typeof status === 'number' && status >= 200 && status < 300) return 'charged'
  if (spec.idempotent || (typeof status === 'number' && status >= 400 && status < 500)) return 'not_charged'
  // A retryable POST timeout (504 scrape_poll_timeout) is documented as safe to retry; treat as not billed.
  if (error.errorClass === 'timeout' || error.errorClass === 'rate_limited') return 'not_charged'
  return 'ambiguous'
}

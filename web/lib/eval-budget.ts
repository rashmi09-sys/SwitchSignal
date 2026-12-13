// Server-only. The shared evaluation budget for the public live mode.
//
// One JSON ledger in a private Vercel Blob store, updated with compare-and-swap (ETag `ifMatch`), so
// concurrent requests can never both spend the last credits. Every run reserves its maximum before it
// starts and settles to the conservative actual afterwards (reported + estimated + possibly-billed).
// Guards: a global ceiling, one live run at a time, a per-visitor daily limit and no duplicate runs.

import { createHash } from 'node:crypto'

export const EVAL_TOTAL = 300
export const EVAL_PER_RUN = 20
/** Per-visitor daily runs. SWITCHSIGNAL_EVAL_PER_VISITOR can raise it briefly for an approved validation run. */
export const EVAL_PER_VISITOR_PER_DAY = 3
const perVisitor = () => Math.max(1, Math.min(10, Number(process.env.SWITCHSIGNAL_EVAL_PER_VISITOR) || EVAL_PER_VISITOR_PER_DAY))
const STALE_RUN_S = 360

export interface EvalRun { kind: 'research' | 'discover'; input: string; visitor: string; at: string; reserved: number; charged: number | null; status: 'running' | 'done' | 'error'; summary?: string }
export interface EvalLedger { spent: number; runs: Record<string, EvalRun>; active: { key: string; at: string } | null }

export interface LedgerStore {
  read(): Promise<{ ledger: EvalLedger; etag: string | null }>
  /** Writes only if the stored version still has `etag` (null = must not exist yet). Returns false on conflict. */
  write(ledger: EvalLedger, etag: string | null): Promise<boolean>
}

const empty = (): EvalLedger => ({ spent: 0, runs: {}, active: null })

export function runKey(kind: string, input: string): string {
  return createHash('sha256').update(`${kind}:${input.trim().toLowerCase().replace(/\s+/g, ' ')}`).digest('hex').slice(0, 24)
}
export function visitorId(ip: string): string {
  return createHash('sha256').update(`ss-eval:${ip}`).digest('hex').slice(0, 16)
}

async function update<T>(store: LedgerStore, fn: (l: EvalLedger) => T | { error: string }): Promise<T | { error: string }> {
  for (let i = 0; i < 6; i++) {
    const { ledger, etag } = await store.read()
    const out = fn(ledger)
    if (out && typeof out === 'object' && 'error' in out) return out
    if (await store.write(ledger, etag)) return out
  }
  return { error: 'The evaluation budget is busy. Try again in a few seconds.' }
}

/**
 * Credits spent before settlement recorded true costs (SWITCHSIGNAL_EVAL_SPENT_CORRECTION, from the Olostep
 * account balance), added so the shared total stays honest.
 */
const correction = () => Math.max(0, Number(process.env.SWITCHSIGNAL_EVAL_SPENT_CORRECTION) || 0)

export async function status(store: LedgerStore) {
  const { ledger: raw } = await store.read()
  const ledger = { ...raw, spent: raw.spent + correction() }
  const busy = !!ledger.active && Date.now() - Date.parse(ledger.active.at) < STALE_RUN_S * 1000
  return { total: EVAL_TOTAL, spent: Math.round(ledger.spent * 10) / 10, remaining: Math.max(0, Math.round((EVAL_TOTAL - ledger.spent) * 10) / 10), perRun: EVAL_PER_RUN, busy, runs: Object.keys(ledger.runs).length }
}

export async function reserve(store: LedgerStore, kind: EvalRun['kind'], input: string, ip: string, max: number, now = new Date()) {
  if (max > EVAL_PER_RUN) return { error: `A run may spend at most ${EVAL_PER_RUN} credits.` }
  const key = runKey(kind, input)
  const visitor = visitorId(ip)
  return update(store, (l) => {
    if (l.active && now.getTime() - Date.parse(l.active.at) < STALE_RUN_S * 1000) return { error: 'Another live evaluation run is in progress. Try again in a minute.' }
    const prev = l.runs[key]
    if (prev) return { error: `This ${kind === 'research' ? 'website' : 'search'} was already run live${prev.summary ? `: ${prev.summary.replace(/\.+$/, '')}` : ''}. Try a different one.` }
    const today = now.toISOString().slice(0, 10)
    if (Object.values(l.runs).filter((r) => r.visitor === visitor && r.at.startsWith(today)).length >= perVisitor()) return { error: `Live evaluation is limited to ${perVisitor()} runs per visitor per day.` }
    if (l.spent + correction() + max > EVAL_TOTAL) return { error: `The shared evaluation budget is used up (${Math.max(0, EVAL_TOTAL - l.spent - correction())} of ${EVAL_TOTAL} credits left). The saved demo still works.` }
    l.spent += max
    l.runs[key] = { kind, input: input.slice(0, 200), visitor, at: now.toISOString(), reserved: max, charged: null, status: 'running' }
    l.active = { key, at: now.toISOString() }
    return { key }
  })
}

/**
 * Settles a run at what Olostep actually charged, even when that exceeds the reservation (it did once:
 * a search billed 15 against an estimate of 5). An unknown outcome keeps the whole reservation.
 */
export async function settle(store: LedgerStore, key: string, charged: number | null, ok: boolean, summary: string) {
  return update(store, (l) => {
    const r = l.runs[key]
    if (r) {
      const c = charged === null ? r.reserved : Math.max(charged, 0)
      l.spent += c - r.reserved
      r.charged = c
      r.status = ok ? 'done' : 'error'
      r.summary = summary.slice(0, 160)
    }
    if (l.active?.key === key) l.active = null
    return { ok: true }
  })
}

export class MemoryLedgerStore implements LedgerStore {
  private data: string | null = null
  private v = 0
  async read() { return { ledger: this.data ? (JSON.parse(this.data) as EvalLedger) : empty(), etag: this.data ? String(this.v) : null } }
  async write(l: EvalLedger, etag: string | null) {
    if ((etag ?? null) !== (this.data ? String(this.v) : null)) return false
    this.data = JSON.stringify(l); this.v++; return true
  }
}

const PATH = 'eval/ledger.json'
export class BlobLedgerStore implements LedgerStore {
  async read() {
    const { get } = await import('@vercel/blob')
    const r = await get(PATH, { access: 'private', useCache: false }).catch(() => null)
    if (!r || r.statusCode !== 200 || !r.stream) return { ledger: empty(), etag: null }
    const text = await new Response(r.stream).text()
    return { ledger: JSON.parse(text) as EvalLedger, etag: r.blob.etag }
  }
  async write(l: EvalLedger, etag: string | null) {
    const { put, BlobPreconditionFailedError } = await import('@vercel/blob')
    try {
      await put(PATH, JSON.stringify(l), { access: 'private', contentType: 'application/json', addRandomSuffix: false, ...(etag ? { ifMatch: etag } : { allowOverwrite: false }) })
      return true
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError || /already exists|precondition/i.test(String(e))) return false
      throw e
    }
  }
}

// A process-local ledger for local end-to-end checks only. Never used on Vercel.
let localStore: MemoryLedgerStore | null = null
export const evalStore = (): LedgerStore =>
  !process.env.VERCEL && process.env.SWITCHSIGNAL_EVAL_STORE === 'memory' ? (localStore ??= new MemoryLedgerStore()) : new BlobLedgerStore()
export const clientIp = (req: Request) => (req.headers.get('x-forwarded-for') ?? '').split(',')[0]!.trim() || req.headers.get('x-real-ip') || 'unknown'

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { OlostepClient, CallContext } from './client.ts'
import { OlostepError } from './errors.ts'

/**
 * Duplicate-submission guard for batches.
 *
 * Live lesson (2026-12-12): a batch whose POST lost its connection was created and billed anyway, and a batch
 * that looked stuck at 0/17 completed and billed later. Olostep bills a batch when it completes, so an
 * unchanged balance proves nothing. Two resubmissions cost 23 duplicate credits.
 *
 * Rules:
 * 1. Every submission is recorded as 'submitting' before the POST, so a dropped connection leaves a trace.
 * 2. The same URL set is never submitted twice unless the earlier batch reached 'failed'.
 * 3. A URL that is in any non-terminal batch ('submitting', 'in_progress', 'unknown') cannot be resubmitted.
 * 4. An 'unknown' entry (no batch id came back) blocks its URLs until a person resolves it after checking
 *    the Olostep dashboard logs (Developer > Logs), with `resolveUnknown`.
 */
export type BatchState = 'submitting' | 'in_progress' | 'completed' | 'failed' | 'unknown'

export interface BatchRecord {
  key: string
  id: string | null
  urls: string[]
  options: Record<string, unknown>
  state: BatchState
  createdAt: string
  updatedAt: string
  note: string | null
}

export interface BatchRegistry {
  all(): BatchRecord[]
  save(records: BatchRecord[]): void
}

export class FileBatchRegistry implements BatchRegistry {
  private readonly file: string
  constructor(file: string) {
    this.file = file
    mkdirSync(dirname(file), { recursive: true })
  }
  all(): BatchRecord[] {
    return existsSync(this.file) ? (JSON.parse(readFileSync(this.file, 'utf8')) as BatchRecord[]) : []
  }
  save(records: BatchRecord[]): void {
    writeFileSync(this.file + '.tmp', JSON.stringify(records, null, 2), { mode: 0o600 })
    renameSync(this.file + '.tmp', this.file)
  }
}

export class MemoryBatchRegistry implements BatchRegistry {
  records: BatchRecord[] = []
  all() {
    return structuredClone(this.records)
  }
  save(r: BatchRecord[]) {
    this.records = structuredClone(r)
  }
}

const TERMINAL: BatchState[] = ['completed', 'failed']

export function batchKey(urls: string[], options: Record<string, unknown>): string {
  const norm = [...new Set(urls.map((u) => u.trim()))].sort()
  return createHash('sha256').update(JSON.stringify([norm, Object.keys(options).sort().map((k) => [k, options[k]])])).digest('hex').slice(0, 24)
}

export class DuplicateBatchError extends OlostepError {
  readonly existing: BatchRecord[]
  constructor(message: string, existing: BatchRecord[]) {
    super('budget_refused', message)
    this.existing = existing
  }
}

/** Submit once. Returns the existing record instead of re-posting when the same batch already exists. */
export async function submitBatchOnce(
  client: OlostepClient,
  registry: BatchRegistry,
  items: Array<{ custom_id: string; url: string }>,
  options: Record<string, unknown> = {},
  ctx: CallContext = {},
  now: () => Date = () => new Date(),
): Promise<{ record: BatchRecord; reused: boolean }> {
  const urls = items.map((i) => i.url)
  const key = batchKey(urls, options)
  const records = registry.all()
  const same = records.find((r) => r.key === key && r.state !== 'failed')
  if (same) {
    if (same.state === 'unknown' || same.state === 'submitting')
      throw new DuplicateBatchError(`An earlier submission of these URLs has an unknown outcome (recorded ${same.createdAt}). Check Developer > Logs on the Olostep dashboard, then resolve it before resubmitting.`, [same])
    return { record: same, reused: true }
  }
  const busy = records.filter((r) => !TERMINAL.includes(r.state) && r.urls.some((u) => urls.includes(u)))
  if (busy.length) {
    const overlap = urls.filter((u) => busy.some((b) => b.urls.includes(u)))
    throw new DuplicateBatchError(`${overlap.length} URL(s) are already in batch(es) that have not finished: ${busy.map((b) => b.id ?? '(no id: unknown outcome)').join(', ')}. Wait for them to complete instead of resubmitting.`, busy)
  }
  const t = now().toISOString()
  const rec: BatchRecord = { key, id: null, urls, options, state: 'submitting', createdAt: t, updatedAt: t, note: null }
  registry.save([...records, rec]) // recorded before the POST, so a dropped connection leaves a trace
  const update = (patch: Partial<BatchRecord>) => {
    const all = registry.all().map((r) => (r.key === key && r.createdAt === t ? { ...r, ...patch, updatedAt: now().toISOString() } : r))
    registry.save(all)
    return all.find((r) => r.key === key && r.createdAt === t)!
  }
  try {
    const res = await client.createBatch({ items, ...options }, ctx)
    return { record: update({ id: res.id, state: res.status === 'completed' ? 'completed' : 'in_progress' }), reused: false }
  } catch (e) {
    const definite = e instanceof OlostepError && ['bad_request', 'invalid_credentials', 'credits_exhausted', 'rate_limited', 'not_found', 'budget_refused', 'halted'].includes(e.errorClass)
    update({ state: definite ? 'failed' : 'unknown', note: e instanceof Error ? e.message : String(e) })
    throw e
  }
}

/** Refresh an in-progress batch's state from Olostep. Status polling is free. */
export async function refreshBatch(client: OlostepClient, registry: BatchRegistry, id: string, now: () => Date = () => new Date()): Promise<BatchRecord | undefined> {
  const b = await client.getBatch(id)
  const state: BatchState = b.status === 'completed' ? 'completed' : b.status === 'failed' ? 'failed' : 'in_progress'
  const all = registry.all().map((r) => (r.id === id ? { ...r, state, updatedAt: now().toISOString() } : r))
  registry.save(all)
  return all.find((r) => r.id === id)
}

/**
 * A person checked the dashboard logs for an 'unknown' submission. If the batch exists, record its id (it will
 * bill on completion); if it does not, mark it failed so the URLs can be submitted again.
 */
export function resolveUnknown(registry: BatchRegistry, key: string, found: { batchId: string } | { notFound: true }, by: string, now: () => Date = () => new Date()): BatchRecord {
  if (!by.trim()) throw new Error('Resolving needs the name of the person who checked the logs')
  const all = registry.all()
  const r = all.find((x) => x.key === key && x.state === 'unknown')
  if (!r) throw new Error('No unknown submission with that key')
  Object.assign(r, 'batchId' in found ? { id: found.batchId, state: 'in_progress' as const } : { state: 'failed' as const }, {
    updatedAt: now().toISOString(),
    note: `${r.note ?? ''} Resolved by ${by.trim()} from dashboard logs: ${'batchId' in found ? `found ${found.batchId}` : 'not found'}.`.trim(),
  })
  registry.save(all)
  return r
}

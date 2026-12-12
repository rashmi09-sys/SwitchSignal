import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import type { CreditEvent, Opportunity, ProofPage, QueueEntry } from '../../types/index.ts'

/**
 * Storage contract. FileStore is the local implementation; a Supabase adapter can implement the
 * same interface (schema in supabase/migrations). STATUS: Supabase adapter not started.
 */
export interface Store {
  saveOpportunity(o: Opportunity): void
  getOpportunity(id: string): Opportunity | undefined
  listOpportunities(): Opportunity[]
  saveProofPage(p: ProofPage): void
  getProofPage(token: string): ProofPage | undefined
  loadQueue(): QueueEntry[]
  saveQueue(q: QueueEntry[]): void
  appendCreditEvent(e: CreditEvent): void
  creditEvents(): CreditEvent[]
}

function atomicWrite(file: string, data: string) {
  const tmp = file + '.tmp'
  writeFileSync(tmp, data, { mode: 0o600 })
  renameSync(tmp, file)
}

export class FileStore implements Store {
  private readonly dir: string
  constructor(dir: string) {
    this.dir = dir
    for (const d of ['opportunities', 'proofs']) mkdirSync(join(/* turbopackIgnore: true */ dir, d), { recursive: true, mode: 0o700 })
  }
  private safeId(id: string) {
    if (!/^[A-Za-z0-9_-]{6,80}$/.test(id)) throw new Error('Invalid id')
    return id
  }
  saveOpportunity(o: Opportunity) {
    atomicWrite(join(/* turbopackIgnore: true */ this.dir, 'opportunities', this.safeId(o.id) + '.json'), JSON.stringify(o, null, 2))
  }
  getOpportunity(id: string) {
    const f = join(/* turbopackIgnore: true */ this.dir, 'opportunities', this.safeId(id) + '.json')
    return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Opportunity) : undefined
  }
  listOpportunities() {
    return readdirSync(join(/* turbopackIgnore: true */ this.dir, 'opportunities'))
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join(/* turbopackIgnore: true */ this.dir, 'opportunities', f), 'utf8')) as Opportunity)
  }
  saveProofPage(p: ProofPage) {
    atomicWrite(join(/* turbopackIgnore: true */ this.dir, 'proofs', this.safeId(p.token) + '.json'), JSON.stringify(p, null, 2))
  }
  getProofPage(token: string) {
    let id: string
    try {
      id = this.safeId(token)
    } catch {
      return undefined
    }
    const f = join(/* turbopackIgnore: true */ this.dir, 'proofs', id + '.json')
    return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as ProofPage) : undefined
  }
  loadQueue() {
    const f = join(/* turbopackIgnore: true */ this.dir, 'queue.json')
    return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as QueueEntry[]) : []
  }
  saveQueue(q: QueueEntry[]) {
    atomicWrite(join(/* turbopackIgnore: true */ this.dir, 'queue.json'), JSON.stringify(q, null, 2))
  }
  appendCreditEvent(e: CreditEvent) {
    appendFileSync(join(/* turbopackIgnore: true */ this.dir, 'credits.jsonl'), JSON.stringify(e) + '\n', { mode: 0o600 })
  }
  creditEvents() {
    const f = join(/* turbopackIgnore: true */ this.dir, 'credits.jsonl')
    return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as CreditEvent) : []
  }
}

export class MemoryStore implements Store {
  opps = new Map<string, Opportunity>()
  pages = new Map<string, ProofPage>()
  queue: QueueEntry[] = []
  events: CreditEvent[] = []
  saveOpportunity(o: Opportunity) {
    this.opps.set(o.id, structuredClone(o))
  }
  getOpportunity(id: string) {
    return this.opps.get(id)
  }
  listOpportunities() {
    return [...this.opps.values()]
  }
  saveProofPage(p: ProofPage) {
    this.pages.set(p.token, p)
  }
  getProofPage(t: string) {
    return this.pages.get(t)
  }
  loadQueue() {
    return structuredClone(this.queue)
  }
  saveQueue(q: QueueEntry[]) {
    this.queue = structuredClone(q)
  }
  appendCreditEvent(e: CreditEvent) {
    this.events.push(e)
  }
  creditEvents() {
    return this.events
  }
}

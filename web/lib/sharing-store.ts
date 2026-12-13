// Server-only. Where proof-page sharing state (approved / revoked) is persisted.
// One interface, chosen by SWITCHSIGNAL_STORE. Only the file backend exists today. Any other value fails
// closed: nothing reads as approved (so nothing becomes public) and every write is refused with a clear error.
// The captured demo needs no credentials: the file backend is the default.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ProofPage } from '../../src/types/index.ts'

export type SharingState = Pick<ProofPage, 'status' | 'approvedBy' | 'approvedAt' | 'revokedAt'>
export type SharingMap = Record<string, SharingState>

export interface SharingStore {
  readonly backend: string
  /** True when writes can succeed. False backends must still answer reads (with nothing approved). */
  readonly writable: boolean
  readAll(): SharingMap
  put(token: string, state: SharingState): void
}

export class FileSharingStore implements SharingStore {
  readonly backend = 'file'
  readonly writable = true
  private readonly dir: string
  constructor(dir: string) {
    this.dir = dir
  }
  private get file() {
    return join(/* turbopackIgnore: true */ this.dir, 'proof-state.json')
  }
  readAll(): SharingMap {
    try {
      return JSON.parse(readFileSync(this.file, 'utf8')) as SharingMap
    } catch {
      return {} // missing or unreadable: every page is a draft, so nothing is public
    }
  }
  put(token: string, state: SharingState) {
    const all = this.readAll()
    all[token] = state
    mkdirSync(this.dir, { recursive: true })
    writeFileSync(this.file + '.tmp', JSON.stringify(all, null, 2), { mode: 0o600 })
    renameSync(this.file + '.tmp', this.file)
  }
}

/** A backend that is named but not available (for example a planned Supabase table without an adapter). */
export class UnavailableSharingStore implements SharingStore {
  readonly writable = false
  readonly backend: string
  private readonly reason: string
  constructor(backend: string, reason: string) {
    this.backend = backend
    this.reason = reason
  }
  readAll(): SharingMap {
    return {}
  }
  put(token: string, state: SharingState): void {
    throw new Error(`Sharing state for ${token.slice(0, 6)}… (${state.status}) cannot be saved: ${this.reason}`)
  }
}

export function sharingStore(env: NodeJS.ProcessEnv = process.env): SharingStore {
  const kind = (env.SWITCHSIGNAL_STORE || 'file').trim().toLowerCase()
  if (kind === 'file') return new FileSharingStore(env.SWITCHSIGNAL_WEB_DATA_DIR || join(/* turbopackIgnore: true */ process.cwd(), '.data'))
  return new UnavailableSharingStore(kind, `the "${kind}" backend is not implemented in this build. Use SWITCHSIGNAL_STORE=file.`)
}

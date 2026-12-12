import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

export interface ResponseCache {
  get(key: string): unknown | undefined
  set(key: string, value: unknown): void
}

export function cacheKey(method: string, path: string, body: unknown): string {
  return createHash('sha256').update(JSON.stringify([method, path, body ?? null])).digest('hex')
}

/** Disk cache so parser work replays saved responses instead of spending credits. */
export class FileCache implements ResponseCache {
  private readonly dir: string
  private readonly ttlMs: number
  constructor(dir: string, ttlSeconds: number) {
    this.dir = dir
    this.ttlMs = ttlSeconds * 1000
    mkdirSync(dir, { recursive: true, mode: 0o700 })
  }
  get(key: string): unknown | undefined {
    const file = join(this.dir, key + '.json')
    if (this.ttlMs <= 0 || !existsSync(file)) return undefined
    try {
      const { savedAt, value } = JSON.parse(readFileSync(file, 'utf8')) as { savedAt: number; value: unknown }
      return Date.now() - savedAt <= this.ttlMs ? value : undefined
    } catch {
      return undefined
    }
  }
  set(key: string, value: unknown): void {
    if (this.ttlMs <= 0) return
    writeFileSync(join(this.dir, key + '.json'), JSON.stringify({ savedAt: Date.now(), value }), { mode: 0o600 })
  }
}

export class MemoryCache implements ResponseCache {
  readonly map = new Map<string, unknown>()
  get(key: string) {
    return this.map.get(key)
  }
  set(key: string, value: unknown) {
    this.map.set(key, value)
  }
}

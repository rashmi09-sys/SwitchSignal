// Server-only. "Connect your own Olostep API key."
//
// The key is checked against Olostep (GET /user/credits/info), then kept only inside an encrypted, HttpOnly,
// SameSite=Strict session cookie scoped to /api. It is never written to disk, never logged, never returned
// to the browser and never shared between visitors: each browser carries its own sealed copy, which expires
// after two hours or when the visitor disconnects. Runs with it never touch the shared hackathon budget.

import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto'

export const OWN_KEY_COOKIE = 'ss_own_key'
const TTL_MS = 2 * 60 * 60 * 1000

function secret(env: NodeJS.ProcessEnv = process.env): Buffer | null {
  const base = env.SWITCHSIGNAL_SESSION_SECRET?.trim() || env.BLOB_READ_WRITE_TOKEN?.trim() || env.OLOSTEP_API_KEY?.trim()
  if (!base || base.length < 16) return null
  return Buffer.from(hkdfSync('sha256', base, 'switchsignal', 'own-key-cookie-v1', 32))
}

export const ownKeyAvailable = (env: NodeJS.ProcessEnv = process.env) => secret(env) !== null

/** A plausible key: no spaces or control characters, sensible length. Olostep decides whether it is real. */
export const plausibleKey = (k: string) => /^[A-Za-z0-9_\-.]{16,200}$/.test(k)

export function seal(apiKey: string, now = Date.now(), env: NodeJS.ProcessEnv = process.env): string {
  const s = secret(env)
  if (!s) throw new Error('Own-key sessions are not configured on this server.')
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', s, iv)
  const body = Buffer.concat([c.update(JSON.stringify({ k: apiKey, exp: now + TTL_MS }), 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url')
}

export function unseal(token: string | undefined | null, now = Date.now(), env: NodeJS.ProcessEnv = process.env): string | null {
  const s = secret(env)
  if (!s || !token) return null
  try {
    const raw = Buffer.from(token, 'base64url')
    if (raw.length < 29) return null
    const d = createDecipheriv('aes-256-gcm', s, raw.subarray(0, 12))
    d.setAuthTag(raw.subarray(12, 28))
    const p = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8')) as { k?: unknown; exp?: unknown }
    if (typeof p.k !== 'string' || typeof p.exp !== 'number' || p.exp < now) return null
    return p.k
  } catch {
    return null
  }
}

export function cookieFrom(req: Request): string | null {
  const m = (req.headers.get('cookie') ?? '').match(new RegExp(`(?:^|;\\s*)${OWN_KEY_COOKIE}=([^;]+)`))
  return m ? m[1]! : null
}

export const ownKeyFrom = (req: Request) => unseal(cookieFrom(req))

const secure = () => (process.env.NODE_ENV === 'production' && !process.env.SWITCHSIGNAL_INSECURE_COOKIES ? '; Secure' : '')
export const setCookie = (token: string) => `${OWN_KEY_COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict${secure()}`
export const clearCookie = () => `${OWN_KEY_COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0${secure()}`

/** A non-reversible label for per-key limits. Never the key itself. */
export const keyLabel = (k: string) => createHash('sha256').update(`ss-own:${k}`).digest('hex').slice(0, 16)

// Per-instance limits. They are a courtesy guard against accidental hammering; Olostep's own account
// limits and the per-run spending cap are what protect the visitor's credits.
const hits = new Map<string, number[]>()
export function allow(bucket: string, max: number, windowMs: number, now = Date.now()): boolean {
  const list = (hits.get(bucket) ?? []).filter((t) => now - t < windowMs)
  if (list.length >= max) {
    hits.set(bucket, list)
    return false
  }
  list.push(now)
  hits.set(bucket, list)
  return true
}
const active = new Set<string>()
export function begin(label: string): boolean {
  if (active.has(label)) return false
  active.add(label)
  return true
}
export const end = (label: string) => void active.delete(label)

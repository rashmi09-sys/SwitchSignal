import { NextResponse } from 'next/server'
import { OlostepClient } from '../../../../src/lib/olostep/client.ts'
import { CreditLedger } from '../../../../src/lib/credits/ledger.ts'
import { OlostepError } from '../../../../src/lib/olostep/errors.ts'
import { allow, clearCookie, ownKeyAvailable, ownKeyFrom, plausibleKey, seal, setCookie } from '@/lib/own-key'
import { clientIp } from '@/lib/eval-budget'

export const dynamic = 'force-dynamic'

/** Reads the balance with the given key. The account endpoint costs no credits. */
async function balance(apiKey: string) {
  const ledger = new CreditLedger({ maxPerRun: 1, maxPerProspect: 1 })
  const client = new OlostepClient({ apiKey, baseUrl: process.env.OLOSTEP_BASE_URL || undefined, ledger, runId: 'own_key_check', maxRetries: 0, timeoutMs: 15_000 })
  const r = await client.creditsInfo()
  return { credits: r.credits, allowUsage: r.allow_usage ?? null }
}

function refusal(e: unknown) {
  if (e instanceof OlostepError && e.errorClass === 'invalid_credentials') return { error: 'Olostep did not accept this key. Nothing was saved.', status: 400 }
  return { error: 'Could not check the key with Olostep right now. Nothing was saved.', status: 502 }
}

const noStore = { 'cache-control': 'no-store' }

/** Is a personal key connected in this browser, and what is its balance? Never returns the key. */
export async function GET(req: Request) {
  if (!ownKeyAvailable()) return NextResponse.json({ available: false, connected: false }, { headers: noStore })
  const key = ownKeyFrom(req)
  if (!key) return NextResponse.json({ available: true, connected: false }, { headers: noStore })
  try {
    return NextResponse.json({ available: true, connected: true, ...(await balance(key)) }, { headers: noStore })
  } catch (e) {
    const r = refusal(e)
    const res = NextResponse.json({ available: true, connected: r.status !== 400, error: r.error }, { headers: noStore })
    if (r.status === 400) res.headers.set('set-cookie', clearCookie())
    return res
  }
}

/** Connects a key: checked server-side with Olostep, then sealed into this browser's session cookie. */
export async function POST(req: Request) {
  if (!ownKeyAvailable()) return NextResponse.json({ error: 'Personal keys are not enabled on this server.' }, { status: 403 })
  if (!allow(`connect:${clientIp(req)}`, 5, 10 * 60_000)) return NextResponse.json({ error: 'Too many attempts. Try again in a few minutes.' }, { status: 429 })
  let b: { apiKey?: unknown }
  try {
    b = await req.json()
  } catch {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 })
  }
  const key = typeof b.apiKey === 'string' ? b.apiKey.trim() : ''
  if (!plausibleKey(key)) return NextResponse.json({ error: 'That does not look like an Olostep API key.' }, { status: 400 })
  try {
    const bal = await balance(key)
    const res = NextResponse.json({ connected: true, ...bal }, { headers: noStore })
    res.headers.set('set-cookie', setCookie(seal(key)))
    return res
  } catch (e) {
    const r = refusal(e)
    return NextResponse.json({ error: r.error }, { status: r.status, headers: noStore })
  }
}

/** Disconnect: the sealed cookie is cleared. Nothing about the key is kept on the server. */
export async function DELETE() {
  const res = NextResponse.json({ connected: false }, { headers: noStore })
  res.headers.set('set-cookie', clearCookie())
  return res
}

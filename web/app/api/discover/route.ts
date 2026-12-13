import { NextResponse } from 'next/server'
import { modeInfo } from '@/lib/mode'
import { evalStore, reserve, settle, clientIp } from '@/lib/eval-budget'
import { liveDataDir } from '@/lib/live'
import { prospectRows } from '@/lib/data'
import { OlostepClient } from '../../../../src/lib/olostep/client.ts'
import { CreditLedger, estimateFor } from '../../../../src/lib/credits/ledger.ts'
import { FileStore } from '../../../../src/lib/storage/store.ts'
import { discoverCompanies } from '../../../../src/lib/discovery/web.ts'
import { buildDiscoveryQuery, matchIcp, type TargetingProfile } from '../../../../src/lib/discovery/icp.ts'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** The estimated cost of one search, from the ledger's price table. The caller must confirm exactly this. */
const SEARCH_CREDITS = estimateFor('POST', 'v1/searches').credits ?? 5

/**
 * Fresh public discovery (POST /v1/searches through the engine's client). Same guards as live research:
 * live mode, the operator token, an explicit confirmation of the spend, and the server-side budget. In
 * captured mode it refuses and never substitutes the saved directory.
 */
export async function POST(req: Request) {
  const mode = modeInfo()
  if (mode.mode !== 'live') return NextResponse.json({ error: mode.reason, mode: 'captured' }, { status: 403 })
  if (!mode.evaluation) {
    const token = process.env.SWITCHSIGNAL_OPERATOR_TOKEN!.trim()
    if (req.headers.get('x-switchsignal-operator') !== token) return NextResponse.json({ error: 'Operator token missing or wrong. Nothing was run.' }, { status: 401 })
  }
  let b: { query?: unknown; limit?: unknown; confirmMaxCredits?: unknown; profile?: TargetingProfile }
  try {
    b = await req.json()
  } catch {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 })
  }
  const profile = b.profile && typeof b.profile.icp === 'string' && b.profile.icp.trim() ? b.profile : null
  const query = (profile ? buildDiscoveryQuery(profile) : String(b.query ?? '')).trim().slice(0, 300)
  if (query.length < 3) return NextResponse.json({ error: 'Describe who you are looking for.' }, { status: 400 })
  if (b.confirmMaxCredits !== SEARCH_CREDITS) return NextResponse.json({ error: `Confirm the search cost of ${SEARCH_CREDITS} credits to run.` }, { status: 400 })
  let evalKey: string | null = null
  if (mode.evaluation) {
    const r = await reserve(evalStore(), 'discover', query, clientIp(req), SEARCH_CREDITS)
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: 429 })
    evalKey = r.key
  }
  const store = new FileStore(liveDataDir())
  const ledger = new CreditLedger({ maxPerRun: mode.budget.maxPerRun, maxPerProspect: mode.budget.maxPerRun }, (e) => store.appendCreditEvent(e))
  const client = new OlostepClient({ apiKey: process.env.OLOSTEP_API_KEY, baseUrl: process.env.OLOSTEP_BASE_URL || undefined, ledger, runId: 'discover_' + Date.now().toString(36) })
  try {
    const r = await discoverCompanies(client, query, { limit: Number(b.limit) || 20, exclude: prospectRows().map((p) => p.domain) })
    const s = ledger.summary()
    if (evalKey) await settle(evalStore(), evalKey, s.actual + s.estimatedUnreported, true, `${r.candidates.length} companies found`)
    const fit = profile ? Object.fromEntries(r.candidates.map((c) => [c.domain, matchIcp(`${c.title ?? ''} ${c.description ?? ''}`, profile)])) : null
    return NextResponse.json({ mode: 'live', ...r, profile, fit, credits: `${s.actual} credits reported by Olostep, ${s.estimatedUnreported} estimated` })
  } catch (e) {
    if (evalKey) await settle(evalStore(), evalKey, null, false, 'stopped with an error').catch(() => {})
    return NextResponse.json({ error: `Live discovery stopped: ${e instanceof Error ? e.message : 'unknown error'}. Check Credits before retrying.` }, { status: 502 })
  }
}

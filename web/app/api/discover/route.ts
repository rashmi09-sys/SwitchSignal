import { NextResponse } from 'next/server'
import { modeInfo } from '@/lib/mode'
import { evalStore, reserve, settle, clientIp } from '@/lib/eval-budget'
import { allow, begin, end, keyLabel, ownKeyFrom } from '@/lib/own-key'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
const SEARCH_CREDITS = estimateFor('POST', 'v1/searches', { query: '', limit: 20 }).credits ?? 15

/**
 * Fresh public discovery (POST /v1/searches through the engine's client). Same guards as live research:
 * live mode, the operator token, an explicit confirmation of the spend, and the server-side budget. In
 * captured mode it refuses and never substitutes the saved directory.
 */
export async function POST(req: Request) {
  const mode = modeInfo()
  let b: { query?: unknown; limit?: unknown; confirmMaxCredits?: unknown; profile?: TargetingProfile; source?: unknown }
  try {
    b = await req.json()
  } catch {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 })
  }
  // Off until its real price is known: one search was billed 15 credits against an estimate of 5, so the
  // spend a visitor confirms would not be honest. Saved-directory matching in the dialog still works.
  if (process.env.SWITCHSIGNAL_LIVE_SEARCH !== 'on') return NextResponse.json({ error: 'Live web search is paused while its credit cost is re-checked. Nothing was run or spent.', mode: mode.mode }, { status: 403 })
  const own = b.source === 'own'
  const apiKey = (own ? ownKeyFrom(req) : process.env.OLOSTEP_API_KEY) ?? undefined
  if (own && !apiKey) return NextResponse.json({ error: 'Connect your Olostep API key first. Nothing was run.' }, { status: 401 })
  if (!own) {
    if (mode.mode !== 'live') return NextResponse.json({ error: mode.reason, mode: 'captured' }, { status: 403 })
    if (!mode.evaluation && req.headers.get('x-switchsignal-operator') !== process.env.SWITCHSIGNAL_OPERATOR_TOKEN!.trim()) return NextResponse.json({ error: 'Operator token missing or wrong. Nothing was run.' }, { status: 401 })
  }
  const profile = b.profile && typeof b.profile.icp === 'string' && b.profile.icp.trim() ? b.profile : null
  const query = (profile ? buildDiscoveryQuery(profile) : String(b.query ?? '')).trim().slice(0, 300)
  if (query.length < 3) return NextResponse.json({ error: 'Describe who you are looking for.' }, { status: 400 })
  if (b.confirmMaxCredits !== SEARCH_CREDITS) return NextResponse.json({ error: `Confirm the search cost of ${SEARCH_CREDITS} credits to run.` }, { status: 400 })
  const label = own ? keyLabel(apiKey!) : ''
  if (own) {
    if (!allow(`own-run:${label}`, 10, 60 * 60_000)) return NextResponse.json({ error: 'Limit reached: 10 runs per hour with a personal key.' }, { status: 429 })
    if (!begin(label)) return NextResponse.json({ error: 'A run with your key is already in progress.' }, { status: 429 })
  }
  let evalKey: string | null = null
  if (!own && mode.evaluation) {
    let r: Awaited<ReturnType<typeof reserve>>
    try {
      r = await reserve(evalStore(), 'discover', query, clientIp(req), SEARCH_CREDITS)
    } catch (e) {
      console.error('eval budget reserve failed', e instanceof Error ? e.message : e)
      return NextResponse.json({ error: `The shared budget could not be checked (${e instanceof Error ? e.message.slice(0, 160) : 'unknown error'}). Nothing was run or spent.` }, { status: 503 })
    }
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: 429 })
    evalKey = r.key
  }
  const throwaway = own || mode.evaluation
  const dataDir = throwaway ? mkdtempSync(join(tmpdir(), 'ss-disc-')) : liveDataDir()
  const store = new FileStore(dataDir)
  // One search, capped at exactly its documented price: the general per-request cap (10) is below it.
  const ledger = new CreditLedger({ maxPerRun: SEARCH_CREDITS, maxPerProspect: SEARCH_CREDITS }, (e) => store.appendCreditEvent(e))
  const client = new OlostepClient({ apiKey, baseUrl: process.env.OLOSTEP_BASE_URL || undefined, ledger, runId: 'discover_' + Date.now().toString(36) })
  try {
    const r = await discoverCompanies(client, query, { limit: Number(b.limit) || 20, exclude: prospectRows().map((p) => p.domain) })
    const s = ledger.summary()
    if (evalKey) await settle(evalStore(), evalKey, s.actual + s.estimatedUnreported, true, `${r.candidates.length} companies found`)
    const fit = profile ? Object.fromEntries(r.candidates.map((c) => [c.domain, matchIcp(`${c.title ?? ''} ${c.description ?? ''}`, profile)])) : null
    const balance = own ? await client.creditsInfo().then((x) => x.credits).catch(() => null) : undefined
    return NextResponse.json({ mode: 'live', source: own ? 'own' : 'shared', ...r, profile, fit, ...(balance !== undefined ? { balance } : {}), credits: `${s.actual} credits reported by Olostep, ${s.estimatedUnreported} estimated` })
  } catch (e) {
    if (evalKey) await settle(evalStore(), evalKey, null, false, 'stopped with an error').catch(() => {})
    return NextResponse.json({ error: `Live discovery stopped: ${e instanceof Error ? e.message : 'unknown error'}. Check Credits before retrying.` }, { status: 502 })
  } finally {
    if (own) end(label)
    if (throwaway) rmSync(dataDir, { recursive: true, force: true })
  }
}

import { NextResponse } from 'next/server'
import { modeInfo } from '@/lib/mode'
import { evalStore, reserve, settle, clientIp } from '@/lib/eval-budget'
import { liveDataDir } from '@/lib/live'
import { OlostepClient } from '../../../../src/lib/olostep/client.ts'
import { CreditLedger } from '../../../../src/lib/credits/ledger.ts'
import { FileStore } from '../../../../src/lib/storage/store.ts'
import { makeProspect, runProspect } from '../../../../src/lib/pipeline/prospect.ts'
import { selectionConfigFromEnv } from '../../../../src/lib/research/company.ts'
import { relevanceConfigFromEnv } from '../../../../src/lib/research/relevance.ts'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

/**
 * Live research. Spends real Olostep credits, so every guard must pass:
 * live mode configured on the server, the operator token, an explicit confirmation of the maximum spend,
 * and a server-side budget that can never exceed the hard cap. In captured mode it refuses and never
 * falls back to captured results.
 */
export async function POST(req: Request) {
  const mode = modeInfo()
  if (mode.mode !== 'live') return NextResponse.json({ error: mode.reason, mode: 'captured' }, { status: 403 })
  if (!mode.evaluation) {
    const token = process.env.SWITCHSIGNAL_OPERATOR_TOKEN!.trim()
    if (req.headers.get('x-switchsignal-operator') !== token) return NextResponse.json({ error: 'Operator token missing or wrong. Nothing was run.' }, { status: 401 })
  }
  let b: { website?: unknown; confirmMaxCredits?: unknown }
  try {
    b = await req.json()
  } catch {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 })
  }
  if (b.confirmMaxCredits !== mode.budget.maxPerProspect) return NextResponse.json({ error: `Confirm the maximum spend of ${mode.budget.maxPerProspect} credits to run.` }, { status: 400 })
  const p = makeProspect(String(b.website ?? ''), 'web: live research')
  if ('error' in p) return NextResponse.json({ error: p.error }, { status: 400 })

  let evalKey: string | null = null
  if (mode.evaluation) {
    const r = await reserve(evalStore(), 'research', p.domain, clientIp(req), mode.budget.maxPerProspect)
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: 429 })
    evalKey = r.key
  }
  const dataDir = liveDataDir()
  const store = new FileStore(dataDir)
  const ledger = new CreditLedger({ maxPerRun: mode.budget.maxPerRun, maxPerProspect: mode.budget.maxPerProspect }, (e) => store.appendCreditEvent(e))
  const client = new OlostepClient({ apiKey: process.env.OLOSTEP_API_KEY, baseUrl: process.env.OLOSTEP_BASE_URL || undefined, ledger, runId: 'web_' + Date.now().toString(36) })
  try {
    const o = await runProspect(p, { client, store, llm: null, selection: selectionConfigFromEnv(), customerSites: relevanceConfigFromEnv().customerSites })
    const s = ledger.summary()
    const summary = o.rejection?.explanation ?? o.proof?.summary ?? o.state
    if (evalKey) await settle(evalStore(), evalKey, s.actual + s.estimatedUnreported, true, `${o.state}: ${summary}`)
    return NextResponse.json({
      mode: 'live',
      evaluation: mode.evaluation,
      rows: o.proof?.rows.length ?? 0,
      domain: o.prospect.domain,
      state: o.state,
      summary: o.rejection?.explanation ?? o.proof?.summary ?? o.state,
      technical: o.assessment?.technicalProof.status ?? 'NOT_RUN',
      relevance: o.assessment?.businessRelevance.level ?? 'none',
      intent: o.assessment?.buyingIntent.level ?? 'none',
      credits: `${s.actual} credits reported by Olostep, ${s.estimatedUnreported} estimated, ${s.ambiguousCalls} possibly billed`,
    })
  } catch (e) {
    if (evalKey) await settle(evalStore(), evalKey, null, false, 'stopped with an error').catch(() => {})
    return NextResponse.json({ error: `Live research stopped: ${e instanceof Error ? e.message : 'unknown error'}. Check Credits and the Olostep dashboard before retrying.` }, { status: 502 })
  }
}

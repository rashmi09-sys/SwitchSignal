import { NextResponse } from 'next/server'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { modeInfo } from '@/lib/mode'
import { evalStore, reserve, settle, clientIp } from '@/lib/eval-budget'
import { allow, begin, end, keyLabel, ownKeyFrom } from '@/lib/own-key'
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
 * Live research. Spends real Olostep credits, from one of three sources, each with its own guards:
 * - "own": the visitor's own key from their sealed session cookie. Never touches the shared budget.
 * - "shared" in judge testing mode: the hackathon key, paid from the persistent 300-credit budget.
 * - "shared" in operator mode: the hackathon key, behind the operator token.
 * Every source needs an explicit confirmation of the maximum spend and is capped per run. Results of
 * shared and own-key runs are returned inline and written only to a throwaway folder, so one visitor's
 * results are never shown to another. In saved mode with no key it refuses and never falls back.
 */
export async function POST(req: Request) {
  const mode = modeInfo()
  let b: { website?: unknown; confirmMaxCredits?: unknown; source?: unknown }
  try {
    b = await req.json()
  } catch {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 })
  }
  const own = b.source === 'own'
  const apiKey = (own ? ownKeyFrom(req) : process.env.OLOSTEP_API_KEY) ?? undefined
  if (own && !apiKey) return NextResponse.json({ error: 'Connect your Olostep API key first. Nothing was run.' }, { status: 401 })
  if (!own) {
    if (mode.mode !== 'live') return NextResponse.json({ error: mode.reason, mode: 'captured' }, { status: 403 })
    if (!mode.evaluation && req.headers.get('x-switchsignal-operator') !== process.env.SWITCHSIGNAL_OPERATOR_TOKEN!.trim()) return NextResponse.json({ error: 'Operator token missing or wrong. Nothing was run.' }, { status: 401 })
  }
  if (b.confirmMaxCredits !== mode.budget.maxPerProspect) return NextResponse.json({ error: `Confirm the maximum spend of ${mode.budget.maxPerProspect} credits to run.` }, { status: 400 })
  const p = makeProspect(String(b.website ?? ''), 'web: live research')
  if ('error' in p) return NextResponse.json({ error: p.error }, { status: 400 })

  const label = own ? keyLabel(apiKey!) : ''
  if (own) {
    if (!allow(`own-run:${label}`, 10, 60 * 60_000)) return NextResponse.json({ error: 'Limit reached: 10 runs per hour with a personal key.' }, { status: 429 })
    if (!begin(label)) return NextResponse.json({ error: 'A run with your key is already in progress.' }, { status: 429 })
  }
  let evalKey: string | null = null
  if (!own && mode.evaluation) {
    let r: Awaited<ReturnType<typeof reserve>>
    try {
      r = await reserve(evalStore(), 'research', p.domain, clientIp(req), mode.budget.maxPerProspect)
    } catch (e) {
      console.error('eval budget reserve failed', e instanceof Error ? e.message : e)
      return NextResponse.json({ error: `The shared budget could not be checked (${e instanceof Error ? e.message.slice(0, 160) : 'unknown error'}). Nothing was run or spent.` }, { status: 503 })
    }
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: 429 })
    evalKey = r.key
  }
  const throwaway = own || mode.evaluation
  const dataDir = throwaway ? mkdtempSync(join(tmpdir(), 'ss-run-')) : liveDataDir()
  const store = new FileStore(dataDir)
  const ledger = new CreditLedger({ maxPerRun: mode.budget.maxPerRun, maxPerProspect: mode.budget.maxPerProspect }, (e) => store.appendCreditEvent(e))
  const client = new OlostepClient({ apiKey, baseUrl: process.env.OLOSTEP_BASE_URL || undefined, ledger, runId: (own ? 'own_' : 'web_') + Date.now().toString(36) })
  try {
    const o = await runProspect(p, { client, store, llm: null, selection: selectionConfigFromEnv(), customerSites: relevanceConfigFromEnv().customerSites })
    const s = ledger.summary()
    const summary = o.rejection?.explanation ?? o.proof?.summary ?? o.state
    if (evalKey) await settle(evalStore(), evalKey, s.actual + s.estimatedUnreported, true, `${o.state}: ${summary}`)
    const balance = own ? await client.creditsInfo().then((r) => r.credits).catch(() => null) : undefined
    return NextResponse.json({
      mode: 'live',
      source: own ? 'own' : 'shared',
      evaluation: mode.evaluation,
      rows: o.proof?.rows.length ?? 0,
      domain: o.prospect.domain,
      state: o.state,
      summary,
      technical: o.assessment?.technicalProof.status ?? 'NOT_RUN',
      relevance: o.assessment?.businessRelevance.level ?? 'none',
      intent: o.assessment?.buyingIntent.level ?? 'none',
      credits: `${s.actual} credits reported by Olostep, ${s.estimatedUnreported} estimated, ${s.ambiguousCalls} possibly billed`,
      ...(balance !== undefined ? { balance } : {}),
      // Unsent drafts only, never sent. Shown inline because live results are not stored.
      outreach: o.outreach
        ? {
            eligible: o.outreach.eligible,
            reason: o.outreach.reason,
            drafts: (o.outreach.variations ?? []).map((v) => ({ label: v.label, channel: v.channel, subject: v.subject, body: v.body, passed: v.validation.every((c) => c.passed) })),
          }
        : null,
    })
  } catch (e) {
    if (evalKey) await settle(evalStore(), evalKey, null, false, 'stopped with an error').catch(() => {})
    return NextResponse.json({ error: `Live research stopped: ${e instanceof Error ? e.message : 'unknown error'}. Check Credits and the Olostep dashboard before retrying.` }, { status: 502 })
  } finally {
    if (own) end(label)
    if (throwaway) rmSync(dataDir, { recursive: true, force: true })
  }
}

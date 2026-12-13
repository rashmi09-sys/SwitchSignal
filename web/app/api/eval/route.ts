import { NextResponse } from 'next/server'
import { modeInfo } from '@/lib/mode'
import { evalStore, status } from '@/lib/eval-budget'
import { OlostepClient } from '../../../../src/lib/olostep/client.ts'
import { CreditLedger } from '../../../../src/lib/credits/ledger.ts'

export const dynamic = 'force-dynamic'

const PUBLIC_HOST = 'switchsignal.vercel.app'

/**
 * Remaining shared evaluation credits. Read-only; never reveals inputs or visitors. On protected deployment
 * URLs (not the public site) it also reads the hackathon account's Olostep balance, a free call, so live
 * validation can compare the account before and after a run.
 */
export async function GET(req: Request) {
  const mode = modeInfo()
  if (!mode.evaluation) return NextResponse.json({ evaluation: false }, { headers: { 'cache-control': 'no-store' } })
  try {
    const body: Record<string, unknown> = { evaluation: true, ...(await status(evalStore())) }
    if ((req.headers.get('host') ?? '') !== PUBLIC_HOST && new URL(req.url).searchParams.get('account') === '1') {
      const client = new OlostepClient({ apiKey: process.env.OLOSTEP_API_KEY, baseUrl: process.env.OLOSTEP_BASE_URL || undefined, ledger: new CreditLedger({ maxPerRun: 1, maxPerProspect: 1 }), runId: 'eval_balance', maxRetries: 0, timeoutMs: 15_000 })
      body.accountCredits = await client.creditsInfo().then((r) => r.credits).catch((e) => `unavailable: ${e instanceof Error ? e.message : 'error'}`)
    }
    return NextResponse.json(body, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ evaluation: true, error: 'Budget unavailable' }, { status: 503 })
  }
}

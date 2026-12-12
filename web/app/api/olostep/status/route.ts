import { NextResponse } from 'next/server'
import { CreditLedger } from '../../../../../src/lib/credits/ledger.ts'
import { OlostepClient } from '../../../../../src/lib/olostep/client.ts'
import { mayChangeSharing } from '@/lib/proof-access'

export const dynamic = 'force-dynamic'

/** Checks the Olostep connection with GET /user/credits/info, which does not use credits. Operator only. */
export async function GET(req: Request) {
  const allowed = mayChangeSharing(req)
  if (!allowed.ok) return NextResponse.json({ error: allowed.reason }, { status: 403 })
  if (!process.env.OLOSTEP_API_KEY?.trim()) return NextResponse.json({ connected: false, error: 'OLOSTEP_API_KEY is not set on the server.' }, { status: 200 })
  try {
    const client = new OlostepClient({ apiKey: process.env.OLOSTEP_API_KEY, baseUrl: process.env.OLOSTEP_BASE_URL || undefined, ledger: new CreditLedger({ maxPerRun: 1, maxPerProspect: 1 }), runId: 'status' })
    const info = await client.creditsInfo()
    return NextResponse.json({ connected: true, credits: info.credits, checkedAt: new Date().toISOString() })
  } catch (e) {
    return NextResponse.json({ connected: false, error: e instanceof Error ? e.message : 'Connection failed' })
  }
}

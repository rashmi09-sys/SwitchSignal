import { NextResponse } from 'next/server'
import { modeInfo } from '@/lib/mode'
import { evalStore, status } from '@/lib/eval-budget'

export const dynamic = 'force-dynamic'

/** Remaining shared evaluation credits. Read-only; never reveals inputs or visitors. */
export async function GET() {
  const mode = modeInfo()
  if (!mode.evaluation) return NextResponse.json({ evaluation: false })
  try {
    return NextResponse.json({ evaluation: true, ...(await status(evalStore())) })
  } catch {
    return NextResponse.json({ evaluation: true, error: 'Budget unavailable' }, { status: 503 })
  }
}

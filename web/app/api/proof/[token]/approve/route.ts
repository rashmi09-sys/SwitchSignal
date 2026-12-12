import { NextResponse } from 'next/server'
import { approvePage } from '@/lib/proof-state'
import { mayChangeSharing } from '@/lib/proof-access'

export const dynamic = 'force-dynamic'

/** Makes a proof page reachable at /proof/:token. Requires the approver's name and an explicit confirmation. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const allowed = mayChangeSharing(req)
  if (!allowed.ok) return NextResponse.json({ error: allowed.reason }, { status: 403 })
  let b: { by?: unknown; confirm?: unknown }
  try {
    b = await req.json()
  } catch {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 })
  }
  if (b.confirm !== true) return NextResponse.json({ error: 'Approval must be confirmed explicitly.' }, { status: 400 })
  try {
    const page = approvePage(token, typeof b.by === 'string' ? b.by : '')
    return NextResponse.json({ status: page.status, approvedBy: page.approvedBy, approvedAt: page.approvedAt })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not approve.' }, { status: 400 })
  }
}

import { NextResponse } from 'next/server'
import { revokePage } from '@/lib/proof-state'
import { mayChangeSharing } from '@/lib/proof-access'

export const dynamic = 'force-dynamic'

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const allowed = mayChangeSharing(req)
  if (!allowed.ok) return NextResponse.json({ error: allowed.reason }, { status: 403 })
  try {
    const page = revokePage(token)
    return NextResponse.json({ status: page.status, revokedAt: page.revokedAt })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not revoke.' }, { status: 400 })
  }
}

import { NextResponse } from 'next/server'
import { isDestination, isPlacement, olostepUrl } from '@/lib/olostep-links'

export const dynamic = 'force-dynamic'

/** Outbound redirect to an official Olostep page. Only known destinations; nothing about the visitor is kept. */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const to = q.get('to')
  const from = q.get('from')
  const dest = olostepUrl(isDestination(to) ? to : 'website', isPlacement(from) ? from : 'unknown', process.env.OLOSTEP_REFERRAL_URL)
  return NextResponse.redirect(dest, { status: 302, headers: { 'cache-control': 'no-store', 'referrer-policy': 'origin' } })
}

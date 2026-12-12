import { NextResponse } from 'next/server'
import { factsFor, validateDraft } from '../../../../../src/lib/outreach/generate.ts'
import { outreachAllowed } from '../../../../../src/lib/qualification/qualify.ts'
import { snapshot } from '@/lib/snapshot'

export const dynamic = 'force-dynamic'

const CHANNELS = ['cold_email', 'linkedin_connect', 'linkedin_followup', 'second_touch_email'] as const

/**
 * Re-runs the outreach validator on an edited draft: every sentence must come from the verified-fact library,
 * the subject from the approved set, no hype, a reference to the sample, and the channel length limit.
 * Validates only. Nothing is stored or sent.
 */
export async function POST(req: Request) {
  let b: { key?: unknown; channel?: unknown; subject?: unknown; body?: unknown }
  try {
    b = await req.json()
  } catch {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 })
  }
  const entry = snapshot.opportunities.find((e) => e.key === b.key)
  if (!entry) return NextResponse.json({ error: 'Unknown opportunity.' }, { status: 404 })
  const gate = outreachAllowed(entry.opportunity)
  if (!gate.allowed) return NextResponse.json({ error: `Outreach is blocked: ${gate.reason}` }, { status: 409 })
  if (!CHANNELS.includes(b.channel as never)) return NextResponse.json({ error: 'Unknown channel.' }, { status: 400 })
  if (typeof b.body !== 'string' || b.body.length > 5000) return NextResponse.json({ error: 'Draft body missing or too long.' }, { status: 400 })
  const subject = typeof b.subject === 'string' && b.subject.trim() ? b.subject : null
  const checks = validateDraft({ channel: b.channel as (typeof CHANNELS)[number], subject, body: b.body }, factsFor(entry.opportunity))
  return NextResponse.json({ checks, passed: checks.every((c) => c.passed) })
}

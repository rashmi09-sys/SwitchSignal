import { Badge, type Tone } from './badge'
import { STATE_LABEL, stateTone } from '@/lib/labels'

const TECH: Record<string, [string, Tone]> = {
  VERIFIED: ['Verified', 'ok'],
  PARTIAL: ['Partial', 'warn'],
  INSUFFICIENT_EVIDENCE: ['Insufficient evidence', 'warn'],
  FAILED: ['Failed', 'bad'],
  NOT_RUN: ['Not run', 'outline'],
  NOT_TESTABLE: ['Not testable', 'outline'],
}
const REL: Record<string, [string, Tone]> = { strong: ['Strong', 'ok'], moderate: ['Moderate', 'accent'], weak: ['Weak', 'warn'], none: ['None', 'outline'] }
const INTENT: Record<string, [string, Tone]> = { explicit: ['Explicit', 'ok'], indirect: ['Indirect', 'warn'], none: ['None observed', 'outline'] }

export function TechnicalBadge({ status }: { status: string }) {
  const [l, t] = TECH[status] ?? [status, 'neutral' as Tone]
  return <Badge tone={t} dot>{l}</Badge>
}
export function RelevanceBadge({ level }: { level: string }) {
  const [l, t] = REL[level] ?? [level, 'neutral' as Tone]
  return <Badge tone={t} dot>{l}</Badge>
}
export function IntentBadge({ level }: { level: string }) {
  const [l, t] = INTENT[level] ?? [level, 'neutral' as Tone]
  return <Badge tone={t} dot>{l}</Badge>
}
export function StateBadge({ state }: { state: string }) {
  return <Badge tone={stateTone(state)}>{STATE_LABEL[state] ?? state}</Badge>
}
export function CheckBadge({ passed }: { passed: boolean }) {
  return <Badge tone={passed ? 'ok' : 'bad'}>{passed ? 'Pass' : 'Fail'}</Badge>
}

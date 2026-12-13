// Pure labels, safe to import from client components (no server-only imports).

export const STATE_LABEL: Record<string, string> = {
  DISCOVERED: 'Discovered',
  RESEARCHING: 'Researching',
  RECIPE_SELECTED: 'Waiting for input',
  PROOF_RUNNING: 'Proof running',
  VERIFIED: 'Verified',
  READY_FOR_REVIEW: 'Ready for review',
  PARTIAL: 'Partial evidence',
  REJECTED: 'Rejected',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence',
  ERROR: 'Error',
}

export function stateTone(state: string): 'ok' | 'warn' | 'bad' | 'neutral' | 'accent' {
  if (state === 'READY_FOR_REVIEW' || state === 'VERIFIED') return 'ok'
  if (state === 'PARTIAL' || state === 'INSUFFICIENT_EVIDENCE' || state === 'RECIPE_SELECTED') return 'warn'
  if (state === 'REJECTED' || state === 'ERROR') return 'bad'
  return 'neutral'
}

import type { Opportunity, OpportunityState, ProofRecord, Rejection, RejectionReason } from '../../types/index.ts'

const ALLOWED: Record<OpportunityState, OpportunityState[]> = {
  DISCOVERED: ['RESEARCHING', 'REJECTED', 'ERROR'],
  RESEARCHING: ['RECIPE_SELECTED', 'REJECTED', 'INSUFFICIENT_EVIDENCE', 'ERROR'],
  RECIPE_SELECTED: ['PROOF_RUNNING', 'REJECTED', 'ERROR'],
  PROOF_RUNNING: ['VERIFIED', 'PARTIAL', 'REJECTED', 'INSUFFICIENT_EVIDENCE', 'ERROR'],
  VERIFIED: ['READY_FOR_REVIEW', 'REJECTED', 'ERROR'],
  PARTIAL: ['REJECTED'],
  REJECTED: [],
  INSUFFICIENT_EVIDENCE: [],
  READY_FOR_REVIEW: ['REJECTED'],
  ERROR: ['DISCOVERED'],
}

export function transition(o: Opportunity, to: OpportunityState, note: string, at = new Date()): void {
  if (!ALLOWED[o.state].includes(to)) throw new Error(`Illegal transition ${o.state} -> ${to}`)
  o.state = to
  o.history.push({ state: to, at: at.toISOString(), note })
}

const TEXT: Record<RejectionReason, string> = {
  insufficient_public_evidence: 'There is not enough public information to build a useful sample.',
  unsupported_business_requirement: 'What this company needs is outside the three supported proof recipes.',
  extraction_failure: 'The sample run did not produce usable data.',
  incorrect_output: 'The extracted data did not match its source pages, so it was discarded.',
  missing_required_fields: 'Required fields were missing from the extracted data.',
  duplicate_prospect: 'This company is already in the queue.',
  irrelevant_industry: "Nothing on the company's site matches a use case Olostep serves in this tool.",
  resolved_competitor_issue: 'The reported competitor issue is already resolved.',
  unverified_company_association: 'We could not show publicly that this person represents a company.',
  stale_buying_signal: 'The signal is too old to act on.',
  credit_limit_reached: 'Stopped before running because the credit limit was reached. Raise the limit to resume.',
  no_measurable_value: 'The sample would not show anything the company could use.',
  test_fixture_not_a_prospect: 'This is a public parser test site. It can demonstrate extraction but is never a sales opportunity.',
  invalid_url: 'The website address is not a public http(s) URL.',
  needs_customer_sample: 'The sample that would matter to this company needs a public website from one of its customers. None is configured, so no credits were spent on a weaker sample.',
  weak_business_relevance: 'The sample worked technically, but it is not something this company would care about, so no outreach was drafted.',
}

export function reject(reason: RejectionReason, detail?: string): Rejection {
  return { reason, explanation: detail ? `${TEXT[reason]} ${detail}` : TEXT[reason] }
}

/**
 * Maps a proof result to the next state. Technical verification only: a VERIFIED proof
 * says the sample works, not that the company wants to buy.
 */
export function stateAfterProof(proof: ProofRecord, candidates: number): { state: OpportunityState; rejection: Rejection | null } {
  switch (proof.status) {
    case 'VERIFIED':
      return { state: 'VERIFIED', rejection: null }
    case 'PARTIAL':
      return { state: 'PARTIAL', rejection: reject('no_measurable_value', `Only ${proof.rows.length} rows passed verification; a sample needs at least 3. No outreach.`) }
    case 'INSUFFICIENT_EVIDENCE':
      return { state: 'INSUFFICIENT_EVIDENCE', rejection: reject('insufficient_public_evidence', proof.summary) }
    case 'UNSUPPORTED':
      return { state: 'REJECTED', rejection: reject('unsupported_business_requirement') }
    case 'FAILED': {
      const firstDrop = proof.droppedRows[0]
      if (candidates > 0) {
        const missing = proof.droppedRows.every((d) => d.check === 'missing_field')
        return { state: 'REJECTED', rejection: reject(missing ? 'missing_required_fields' : 'incorrect_output', firstDrop ? `First problem: ${firstDrop.detail}.` : undefined) }
      }
      return { state: 'REJECTED', rejection: reject('extraction_failure', proof.summary) }
    }
  }
}

/** The single gate for outreach. NO PROOF, NO PITCH. */
export function outreachAllowed(o: Pick<Opportunity, 'proof' | 'research'> & { assessment?: Opportunity['assessment'] }): { allowed: boolean; reason: string } {
  if (!o.proof) return { allowed: false, reason: 'No proof was run.' }
  if (o.research?.isTestFixture) return { allowed: false, reason: 'Parser test sites never receive outreach.' }
  if (o.proof.status !== 'VERIFIED') return { allowed: false, reason: `Proof status is ${o.proof.status}. No proof, no pitch.` }
  if (o.proof.rows.length < 3) return { allowed: false, reason: 'Fewer than 3 verified rows. No proof, no pitch.' }
  if (o.proof.checks.some((c) => !c.passed && c.id !== 'snapshot_only')) return { allowed: false, reason: 'A verification check failed. No proof, no pitch.' }
  // Business relevance is a separate gate from technical success. Records without an assessment predate Phase 2C.
  const rel = o.assessment?.businessRelevance.level
  if (o.assessment && rel !== 'strong' && rel !== 'moderate') return { allowed: false, reason: `The proof works, but its business relevance is ${rel}. A working sample nobody needs is not a pitch.` }
  return { allowed: true, reason: `Proof verified with ${o.proof.rows.length} rows. Drafts require human approval before anything is sent.` }
}

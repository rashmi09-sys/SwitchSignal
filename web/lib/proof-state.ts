// Server-only. Sharing state for proof pages (draft, approved, revoked), kept outside the snapshot so that
// approving a page never rewrites captured data. Persisted through lib/sharing-store (file by default).
import { approve, revoke } from '../../src/lib/proof/page.ts'
import type { ProofPage } from '../../src/types/index.ts'
import { snapshot } from './snapshot'
import { sharingStore } from './sharing-store'

const read = () => sharingStore().readAll()

/** The proof page with its current sharing state. Undefined when the token is unknown. */
export function getProofPage(token: string): ProofPage | undefined {
  const base = snapshot.proofPages[token]?.page
  if (!base) return undefined
  const s = read()[token]
  return s ? { ...base, ...s } : base
}

export function opportunityKeyFor(token: string): string | undefined {
  return snapshot.proofPages[token]?.key
}

export function approvePage(token: string, by: string): ProofPage {
  const page = getProofPage(token)
  if (!page) throw new Error('Unknown proof page')
  const next = approve(page, by) // throws without a name, or for a revoked page
  sharingStore().put(token, { status: next.status, approvedBy: next.approvedBy, approvedAt: next.approvedAt, revokedAt: next.revokedAt })
  return next
}

export function revokePage(token: string): ProofPage {
  const page = getProofPage(token)
  if (!page) throw new Error('Unknown proof page')
  const next = revoke(page)
  sharingStore().put(token, { status: next.status, approvedBy: next.approvedBy, approvedAt: next.approvedAt, revokedAt: next.revokedAt })
  return next
}

// Server-only. Sharing state for proof pages (draft, approved, revoked), kept outside the snapshot so that
// approving a page never rewrites captured data. Stored as JSON in SWITCHSIGNAL_DATA_DIR (default web/.data).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { approve, revoke } from '../../src/lib/proof/page.ts'
import type { ProofPage } from '../../src/types/index.ts'
import { snapshot } from './snapshot'

type State = Record<string, Pick<ProofPage, 'status' | 'approvedBy' | 'approvedAt' | 'revokedAt'>>

const dir = () => process.env.SWITCHSIGNAL_WEB_DATA_DIR || join(process.cwd(), '.data')
const file = () => join(dir(), 'proof-state.json')

function read(): State {
  try {
    return JSON.parse(readFileSync(file(), 'utf8')) as State
  } catch {
    return {}
  }
}

function write(s: State) {
  mkdirSync(dir(), { recursive: true })
  writeFileSync(file() + '.tmp', JSON.stringify(s, null, 2), { mode: 0o600 })
  renameSync(file() + '.tmp', file())
}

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
  const s = read()
  s[token] = { status: next.status, approvedBy: next.approvedBy, approvedAt: next.approvedAt, revokedAt: next.revokedAt }
  write(s)
  return next
}

export function revokePage(token: string): ProofPage {
  const page = getProofPage(token)
  if (!page) throw new Error('Unknown proof page')
  const next = revoke(page)
  const s = read()
  s[token] = { status: next.status, approvedBy: next.approvedBy, approvedAt: next.approvedAt, revokedAt: next.revokedAt }
  write(s)
  return next
}

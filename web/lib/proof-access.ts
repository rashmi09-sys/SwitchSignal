// Server-only helpers for proof pages: the opportunity behind a page, its sanitized rows, and who may change sharing.
import { exportData, sanitizeRows } from '../../src/lib/proof/page.ts'
import { snapshot } from './snapshot'
import { opportunityKeyFor } from './proof-state'

export function opportunityForToken(token: string) {
  const key = opportunityKeyFor(token)
  return key ? snapshot.opportunities.find((e) => e.key === key) : undefined
}

/** Sanitized rows, with the sections the caller demonstration cites first. */
export function rowsForToken(token: string) {
  const e = opportunityForToken(token)
  if (!e) return []
  const rows = sanitizeRows(e.opportunity)
  const cited = new Set((e.opportunity.proof?.agentDemo?.answers ?? []).flatMap((a) => a.citations.map((c) => c.section)))
  return [...rows.filter((r) => cited.has(String(r.title))), ...rows.filter((r) => !cited.has(String(r.title)))]
}

export function exportForToken(token: string, format: 'json' | 'csv'): string | null {
  const e = opportunityForToken(token)
  return e ? exportData(e.opportunity, format) : null
}

/**
 * Changing whether a proof page is public is an operator action. Allowed from the machine running the app
 * (localhost), or with the operator token. A deployed instance without a token can never be opened to the public.
 */
export function mayChangeSharing(req: Request): { ok: true } | { ok: false; reason: string } {
  const token = process.env.SWITCHSIGNAL_OPERATOR_TOKEN?.trim()
  const given = req.headers.get('x-switchsignal-operator')
  if (token && token.length >= 24 && given && given === token) return { ok: true }
  const host = (req.headers.get('host') ?? '').split(':')[0]
  const forwarded = req.headers.get('x-forwarded-for')
  if ((host === 'localhost' || host === '127.0.0.1') && !forwarded?.split(',').some((ip) => !['127.0.0.1', '::1', ''].includes(ip.trim()))) return { ok: true }
  return { ok: false, reason: 'Only the operator can change sharing: run the app locally, or send the operator token.' }
}

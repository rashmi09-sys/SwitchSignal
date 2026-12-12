import { NextResponse } from 'next/server'
import { parseCsv } from '../../../../src/lib/csv/csv.ts'
import { checkPublicUrl, domainKey } from '../../../../src/lib/security/url.ts'
import { snapshot } from '@/lib/snapshot'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 200_000
const MAX_ROWS = 500

export interface ImportRow {
  line: number
  input: string
  domain: string | null
  status: 'new' | 'duplicate' | 'already_researched' | 'invalid'
  reason: string
}

/**
 * Validates a pasted list or CSV of company websites. Pure parsing: nothing is researched and no credits are used.
 * Accepts a header row with a domain, website or url column, or one website per line.
 */
export async function POST(req: Request) {
  const text = await req.text()
  if (text.length > MAX_BYTES) return NextResponse.json({ error: `File too large (limit ${MAX_BYTES / 1000} KB).` }, { status: 413 })
  let body: { text?: unknown }
  try {
    body = JSON.parse(text)
  } catch {
    return NextResponse.json({ error: 'Expected JSON with a "text" field.' }, { status: 400 })
  }
  if (typeof body.text !== 'string' || !body.text.trim()) return NextResponse.json({ error: 'Nothing to import.' }, { status: 400 })

  const table = parseCsv(body.text)
  const header = table[0]?.map((h) => h.trim().toLowerCase()) ?? []
  const col = ['domain', 'website', 'url', 'company website'].map((c) => header.indexOf(c)).find((i) => i >= 0)
  const dataRows = col !== undefined ? table.slice(1) : table
  const offset = col !== undefined ? 2 : 1
  if (dataRows.length > MAX_ROWS) return NextResponse.json({ error: `Too many rows (limit ${MAX_ROWS}).` }, { status: 413 })

  const researched = new Set(snapshot.opportunities.map((e) => e.opportunity.prospect.domain))
  const seen = new Map<string, number>()
  const rows: ImportRow[] = dataRows.map((r, i) => {
    const input = (r[col ?? 0] ?? '').trim()
    const line = i + offset
    const withScheme = /^https?:\/\//i.test(input) ? input : `https://${input}`
    const check = checkPublicUrl(withScheme)
    if (!input) return { line, input, domain: null, status: 'invalid', reason: 'Empty value' }
    if (!check.ok) return { line, input, domain: null, status: 'invalid', reason: check.reason }
    const domain = domainKey(withScheme)
    if (!domain) return { line, input, domain: null, status: 'invalid', reason: 'Not a website address' }
    if (seen.has(domain)) return { line, input, domain, status: 'duplicate', reason: `Same company as line ${seen.get(domain)}` }
    seen.set(domain, line)
    if (researched.has(domain)) return { line, input, domain, status: 'already_researched', reason: 'Already has captured research' }
    return { line, input, domain, status: 'new', reason: 'Ready to research' }
  })
  return NextResponse.json({
    rows,
    summary: {
      total: rows.length,
      new: rows.filter((r) => r.status === 'new').length,
      duplicates: rows.filter((r) => r.status === 'duplicate').length,
      alreadyResearched: rows.filter((r) => r.status === 'already_researched').length,
      invalid: rows.filter((r) => r.status === 'invalid').length,
    },
  })
}

import { randomBytes } from 'node:crypto'
import type { Opportunity, ProofPage } from '../../types/index.ts'
import { toCsv } from '../csv/csv.ts'
import { RECIPES } from '../recipes/index.ts'

export const OLOSTEP_SIGNUP_URL = 'https://www.olostep.com'

/** 192 bits of randomness, URL-safe. Unguessable, so pages are unlisted by default. */
export function newToken(): string {
  return randomBytes(24).toString('base64url')
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const PHONE = /(?<!\w)\+?\d[\d\s().-]{8,}\d(?!\w)/g

/** Remove personal contact details that may appear inside scraped text. */
export function redact(s: string): string {
  return s.replace(EMAIL, '[email removed]').replace(PHONE, (m) => (/\d{4}-\d{2}-\d{2}/.test(m) ? m : '[phone removed]'))
}

export function sanitizeRows(o: Opportunity): Array<Record<string, string | number | null>> {
  const cols = RECIPES[o.proof!.recipe].columns
  return o.proof!.rows.map((r) => {
    const rec = r as unknown as Record<string, unknown>
    return Object.fromEntries(cols.map((c) => {
      const v = rec[c]
      return [c, typeof v === 'string' ? redact(v) : typeof v === 'number' ? v : v == null ? null : String(v)]
    }))
  })
}

function shellQuote(s: string): string {
  return `'${s.replaceAll("'", `'\\''`)}'`
}

export function reproducibleCode(o: Opportunity): { curl: string; node: string } {
  const reqs = o.proof!.requests
  const curl = reqs
    .map((r) => `curl -s -X ${r.method} https://api.olostep.com${r.path} \\\n  -H "Authorization: Bearer $OLOSTEP_API_KEY" \\\n  -H "Content-Type: application/json"` + (r.body ? ` \\\n  -d ${shellQuote(JSON.stringify(r.body))}` : ''))
    .join('\n\n')
  const node =
    `// Node 18+. Set OLOSTEP_API_KEY in your environment first.\n` +
    `const requests = ${JSON.stringify(reqs.map(({ method, path, body }) => ({ method, path, body })), null, 2)}\n` +
    `for (const r of requests) {\n` +
    `  const res = await fetch('https://api.olostep.com' + r.path, {\n` +
    `    method: r.method,\n` +
    `    headers: { Authorization: 'Bearer ' + process.env.OLOSTEP_API_KEY, 'Content-Type': 'application/json' },\n` +
    `    body: r.body ? JSON.stringify(r.body) : undefined,\n` +
    `  })\n` +
    `  console.log(r.path, res.status, (await res.json()).credits_consumed)\n` +
    `}\n`
  return { curl, node }
}

/** Builds the page in draft state. Nothing is public until a named person approves it. */
export function buildProofPage(o: Opportunity, now = new Date()): ProofPage {
  if (!o.proof || o.proof.status !== 'VERIFIED') throw new Error('Proof pages are only built for verified proofs')
  const token = newToken()
  const recipe = RECIPES[o.proof.recipe]
  return {
    token,
    opportunityId: o.id,
    status: 'draft',
    approvedBy: null,
    approvedAt: null,
    revokedAt: null,
    createdAt: now.toISOString(),
    content: {
      company: o.prospect.name ?? o.research?.title ?? o.prospect.domain,
      useCase: `${recipe.label} for ${recipe.audience.toLowerCase()}`,
      evidence: (o.research?.evidence ?? []).slice(0, 4).map(redact),
      sampleWork: `${recipe.sampleWork}. ${o.proof.summary}.`,
      preview: sanitizeRows(o).slice(0, 5),
      validation: o.proof.checks,
      sourceUrls: o.proof.sources.map((s) => s.url),
      executedAt: o.proof.finishedAt,
      downloads: { json: `/proof/${token}/data.json`, csv: `/proof/${token}/data.csv` },
      reproducibleCode: reproducibleCode(o),
      cta: { label: 'Run this yourself with Olostep', url: OLOSTEP_SIGNUP_URL },
      ...(o.proof.illustrative
        ? {
            useCase: `Agent knowledge from a ${o.proof.illustrative.vertical} website, for ${o.prospect.name ?? o.prospect.domain}'s calling agents`,
            sampleWork: `Source-linked answers built from the public website of ${o.proof.illustrative.business} (illustrative). ${o.proof.summary}.`,
            // Lead with the sections the caller questions were answered from.
            preview: (() => {
              const cited = new Set((o.proof.agentDemo?.answers ?? []).flatMap((a) => a.citations.map((c) => c.section)))
              const rows = sanitizeRows(o)
              return [...rows.filter((r) => cited.has(String(r.title))), ...rows.filter((r) => !cited.has(String(r.title)))].slice(0, 5)
            })(),
            illustrativeNotice: o.proof.illustrative.notice,
            agentDemo: o.proof.agentDemo ?? null,
          }
        : {}),
    },
  }
}

export function approve(page: ProofPage, by: string, now = new Date()): ProofPage {
  if (!by.trim()) throw new Error('Approval needs the name of the person approving')
  if (page.status === 'revoked') throw new Error('A revoked page cannot be approved again. Create a new one.')
  return { ...page, status: 'approved', approvedBy: by.trim(), approvedAt: now.toISOString() }
}

export function revoke(page: ProofPage, now = new Date()): ProofPage {
  return { ...page, status: 'revoked', revokedAt: now.toISOString() }
}

/** What a public request for /proof/:token may see. Drafts and revoked pages are not served. */
export function publicView(page: ProofPage | undefined): { status: 200; page: ProofPage } | { status: 404 } {
  return page && page.status === 'approved' ? { status: 200, page } : { status: 404 }
}

export function exportData(o: Opportunity, format: 'json' | 'csv'): string {
  const rows = sanitizeRows(o)
  return format === 'csv' ? toCsv(rows, RECIPES[o.proof!.recipe].columns) : JSON.stringify({ recipe: o.proof!.recipe, capturedAt: o.proof!.finishedAt, rows }, null, 2)
}

import type { OlostepClient } from '../olostep/client.ts'
import { searchLinks } from '../../schemas/olostep.ts'

/**
 * Fresh public discovery: a natural-language request becomes one Olostep web search (POST /v1/searches);
 * each result becomes a candidate company keyed by its domain. Directory, social and code-hosting sites are
 * kept as sources but never treated as the company itself. A search result alone never qualifies a lead:
 * candidates only enter the existing research pipeline when a person selects them.
 */
export interface Candidate {
  domain: string
  website: string
  title: string | null
  description: string | null
  /** The search results that mention this domain. */
  sources: string[]
}

const NOT_A_COMPANY = /(^|\.)(linkedin|crunchbase|ycombinator|wikipedia|github|gitlab|medium|youtube|twitter|x|facebook|instagram|reddit|g2|capterra|producthunt|tracxn|pitchbook|glassdoor|indeed|substack|quora|apple|play\.google|google|bloomberg|techcrunch|forbes|news\.ycombinator)\.[a-z.]+$/i

export function domainOf(input: string): string | null {
  const t = input.trim()
  if (!t || /\s/.test(t)) return null
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    if (!/\.[a-z]{2,}$/i.test(u.hostname)) return null
    return u.hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
}

/** Domains typed directly ("rezora.io, acme.com"). Returns [] for a natural-language request. */
export function domainsInRequest(q: string): string[] {
  const parts = q.split(/[\s,;]+/).filter(Boolean)
  const ds = parts.map(domainOf)
  return ds.every(Boolean) ? [...new Set(ds as string[])] : []
}

export function candidatesFrom(links: Array<{ url: string; title: string | null; description: string | null }>, exclude: string[] = []): Candidate[] {
  const out = new Map<string, Candidate>()
  for (const l of links) {
    const d = domainOf(l.url)
    if (!d || NOT_A_COMPANY.test(d) || exclude.includes(d)) continue
    const c = out.get(d)
    if (c) c.sources.push(l.url)
    else out.set(d, { domain: d, website: `https://${d}/`, title: l.title, description: l.description, sources: [l.url] })
  }
  return [...out.values()]
}

export async function discoverCompanies(client: OlostepClient, query: string, o: { limit?: number; exclude?: string[] } = {}) {
  const typed = domainsInRequest(query)
  if (typed.length) return { query, searched: false, candidates: typed.map((d) => ({ domain: d, website: `https://${d}/`, title: null, description: null, sources: [] })) }
  const limit = Math.max(5, Math.min(o.limit ?? 20, 50))
  const r = await client.search({ query, limit })
  return { query, searched: true, candidates: candidatesFrom(searchLinks(r), o.exclude) }
}

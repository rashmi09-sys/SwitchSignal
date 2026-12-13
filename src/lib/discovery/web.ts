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

export interface DiscoveryStats {
  links: number
  directories: number
  duplicates: number
  alreadyResearched: number
  candidates: number
}

export function candidatesFrom(links: Array<{ url: string; title: string | null; description: string | null }>, exclude: string[] = []): Candidate[] {
  return classify(links, exclude).candidates
}

/** Counts every result: directories, duplicate domains and already-researched companies are reported, never silently dropped. */
export function classify(links: Array<{ url: string; title: string | null; description: string | null }>, exclude: string[] = []) {
  const out = new Map<string, Candidate>()
  const stats: DiscoveryStats = { links: links.length, directories: 0, duplicates: 0, alreadyResearched: 0, candidates: 0 }
  const directories: string[] = []
  const seenExcluded = new Set<string>()
  for (const l of links) {
    const d = domainOf(l.url)
    if (!d) continue
    if (NOT_A_COMPANY.test(d)) {
      stats.directories++
      directories.push(l.url)
      continue
    }
    if (exclude.includes(d)) {
      if (!seenExcluded.has(d)) stats.alreadyResearched++
      seenExcluded.add(d)
      continue
    }
    const c = out.get(d)
    if (c) {
      c.sources.push(l.url)
      stats.duplicates++
    } else out.set(d, { domain: d, website: `https://${d}/`, title: l.title, description: l.description, sources: [l.url] })
  }
  stats.candidates = out.size
  return { candidates: [...out.values()], directories, stats }
}

/** "Find 15 …" → 15. Bounded by what one search can return. */
export function requestedCount(q: string): number | null {
  const m = /\b(?:find|get|show|list)\s+(\d{1,3})\b/i.exec(q) ?? /\b(\d{1,3})\s+(?:companies|prospects|startups|leads)\b/i.exec(q)
  return m ? Math.max(1, Math.min(Number(m[1]), 100)) : null
}

export async function discoverCompanies(client: OlostepClient, query: string, o: { limit?: number; exclude?: string[] } = {}) {
  const typed = domainsInRequest(query)
  if (typed.length) return { query, searched: false, requested: typed.length, candidates: typed.map((d) => ({ domain: d, website: `https://${d}/`, title: null, description: null, sources: [] })), directories: [], stats: null }
  const requested = requestedCount(query)
  const limit = Math.max(5, Math.min(o.limit ?? requested ?? 20, 20))
  const r = await client.search({ query, limit })
  const c = classify(searchLinks(r), o.exclude)
  return { query, searched: true, requested, ...c }
}

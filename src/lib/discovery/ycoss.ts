import { makeProspect } from '../pipeline/prospect.ts'
import type { Prospect } from '../../types/index.ts'

/**
 * Prospect source: the community yc-oss API (https://github.com/yc-oss/api), a daily export of YC's public
 * directory published as JSON on GitHub Pages. Used because ycombinator.com/companies renders its list with
 * JavaScript and showed 0 companies to Olostep in two live attempts (2026-12-12), with and without a wait.
 *
 * Olostep returns these JSON files as markdown with escaped characters (\_ and friends). STATUS: the
 * meta.json endpoint was read live; the per-company record fields are assumed from the project's README
 * and must be confirmed on one live capture of a tag file before the benchmark.
 */
export const YC_OSS_META = 'https://yc-oss.github.io/api/meta.json'
export const ycOssTagUrl = (tag: string) => `https://yc-oss.github.io/api/tags/${encodeURIComponent(tag)}.json`

/** Undo markdown escaping that Olostep adds to raw JSON, then parse. */
export function parseOlostepJson(markdown: string): unknown {
  const text = markdown.replace(/\\([\\_*[\]`#<>-])/g, '$1').trim()
  return JSON.parse(text)
}

export interface YcOssMeta {
  lastUpdated: string | null
  tags: Array<{ slug: string; name: string; count: number; api: string }>
}

export function parseMeta(markdown: string): YcOssMeta {
  const m = parseOlostepJson(markdown) as { last_updated?: string; tags?: Record<string, { name: string; count: number; api: string }> }
  return {
    lastUpdated: m.last_updated ?? null,
    tags: Object.entries(m.tags ?? {}).map(([slug, t]) => ({ slug, name: t.name, count: t.count, api: t.api })),
  }
}

/**
 * Turn a tag file into prospects in listed order. Records without a public website are skipped and
 * reported, never guessed. Duplicates by domain keep the first occurrence.
 */
export function prospectsFromTag(markdown: string, tag: string, limit: number, now = new Date()): { prospects: Prospect[]; skipped: Array<{ rank: number; name: string; reason: string }> } {
  const rows = parseOlostepJson(markdown)
  if (!Array.isArray(rows)) throw new Error('Expected a JSON array of companies')
  const prospects: Prospect[] = []
  const skipped: Array<{ rank: number; name: string; reason: string }> = []
  const seen = new Set<string>()
  rows.forEach((r: { name?: string; website?: string; url?: string }, i) => {
    if (prospects.length >= limit) return
    const rank = i + 1
    const name = r.name ?? `#${rank}`
    if (!r.website) return void skipped.push({ rank, name, reason: 'No website in the record' })
    const p = makeProspect(r.website, `yc-oss tag "${tag}" (${ycOssTagUrl(tag)}) rank ${rank}, captured ${now.toISOString().slice(0, 10)}`, rank, r.name ?? null, now)
    if ('error' in p) return void skipped.push({ rank, name, reason: p.error })
    if (seen.has(p.domain)) return void skipped.push({ rank, name, reason: 'Duplicate domain' })
    seen.add(p.domain)
    prospects.push(p)
  })
  return { prospects, skipped }
}

export interface YcOssRecord {
  name?: string
  website?: string
  status?: string
  batch?: string
  launched_at?: number
  one_liner?: string
  team_size?: number
  url?: string
}

/**
 * The documented selection rule for a benchmark sample: Active companies with a website, newest launch
 * first (ties by name), first `n`. Deterministic for a given capture, so anyone can reproduce the list.
 */
export function selectNewestActive(rows: YcOssRecord[], n: number): YcOssRecord[] {
  return rows
    .filter((r) => r.status === 'Active' && !!r.website)
    .sort((a, b) => (b.launched_at ?? 0) - (a.launched_at ?? 0) || (a.name ?? '').localeCompare(b.name ?? ''))
    .slice(0, n)
}

export const SELECTION_RULE = 'yc-oss tag file, status Active with a website, sorted by launched_at descending then name, first N'

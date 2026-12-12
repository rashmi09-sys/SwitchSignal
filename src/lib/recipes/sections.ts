import type { KnowledgeRow, RowIssue, SourceCapture } from '../../types/index.ts'
import { validCapture } from './types.ts'

/**
 * Agent knowledge from a business website: one record per section a caller could ask about
 * (a service, a program, a process step, a service area, an office), not one record per page.
 *
 * Built on a real brokerage site (2026-12-12). Findings that shaped it:
 * - Olostep's markdown joins words in styled headings ("WeDoThingsDifferently"). Titles restore the spacing and
 *   verification checks the title against the heading with spaces ignored.
 * - Every page repeats a "Talk To Our Experts" block; passages found on more than one captured page are dropped.
 * - Contact cards name individual agents with their own email addresses. Such sections are left out entirely.
 */

export const MAX_SECTION_ROWS = 60
/** Posts older than this are not used as answers: they describe how things were (live finding: a 2018 post gave a temporary office address). */
export const STALE_AFTER_DAYS = 3 * 365
const MIN_CONTENT = 40

/** Headings that introduce calls to action, testimonials, sign-ups and lists of posts, not facts. */
const SKIP_HEADING =
  /looking for more|talk to our experts|hear what|testimonial|keep reading|more about|see all|get ahead|let.?s chat|meet ?with ?us|want to (sell|learn|buy)|thinking about buying|questions about the market|have more questions|reach out|sign up|newsletter|scroll|results completely|our ?3-?phase|buying support for any|follow us/i

const ADDRESS = /\b\d{1,5}\s+(?:[NSEW]\.?\s+)?[A-Z0-9][\w.]*(?:\s+[A-Z][\w.]*)*\s+(?:St|Street|Ave|Avenue|Blvd|Boulevard|Dr|Drive|Parkway|Pkwy|Place|Rd|Road|Lane|Ln|Way)\b/
const PERSONAL_EMAIL = /\[email removed\]|\b(?!hello@|info@|contact@|office@|support@|team@)[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/

/** The same text transformation is applied to the source page for verification. */
export function plainLine(line: string): string {
  return line
    .replace(/<!--.*?-->/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/^\s*(?:>\s?|[-*+]\s+)/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Every line of the page in plain form. Verification checks extracted text against this. */
export function plainPage(md: string): string {
  return md.split('\n').map(plainLine).filter(Boolean).join('\n')
}

function isNoise(l: string): boolean {
  if (!l) return true
  if (/^\d{1,2}$/.test(l)) return true // step numbers "01"
  if (/^(play video|send|menu|δ)$/i.test(l)) return true
  if (/^Posted on [A-Z][a-z]+ \d{1,2}, \d{4}/.test(l)) return true
  if (/indicates required fields|for validation purposes/i.test(l)) return true
  // Lines that are only a phone number and/or an inbox: contact chrome, not a fact a caller asks about.
  if (/^[\d.\s()+-]{7,}(\|\s*\S+@\S+)?$/.test(l)) return true
  const letters = l.replace(/[^A-Za-z]/g, '').length
  return letters < 3
}

/** Restores word spacing in headings whose styling Olostep's markdown joined together. */
export function humanizeHeading(h: string): string {
  if (/\s/.test(h) || h.length < 8) return h
  return h
    .replace(/([A-Z]{2,})([A-Z][a-z])/g, '$1 $2') // FAQAbout -> FAQ About
    .replace(/^A([A-Z][a-z])/, 'A $1') // ADedicated -> A Dedicated
    .replace(/([a-z’'])([A-Z])/g, '$1 $2').replace(/([A-Za-z])(\d)/g, '$1 $2').replace(/(\d)([A-Za-z])/g, '$1 $2').replace(/&/g, ' & ').replace(/\s+/g, ' ').trim()
}

const squash = (s: string) => s.replace(/\s+/g, '')

export type Topic = 'offices' | 'service_area' | 'programs' | 'process' | 'client_situations' | 'brokerage' | 'availability' | 'about'

/** Deterministic, so verification can recompute it. */
export function topicOf(title: string, content: string): Topic {
  const t = title
  const all = `${title}\n${content}`
  // An address list: street addresses and no long prose lines.
  if (ADDRESS.test(content) && content.split('\n').every((l) => l.length <= 120)) return 'offices'
  if (/\bareas?\b.*\bserve|\bserve\b|service areas?/i.test(t) || /licensed in all three jurisdictions/i.test(content) && /\barea/i.test(t)) return 'service_area'
  if (/concierge|make me sell|coming soon|private exclusive|staging|off-market/i.test(t)) return 'programs'
  if (/process|prepare to purchase|searching|negotiat|closing|time to move|meet, review|preparing your home|on the market/i.test(t)) return 'process'
  if (/military|pcs|relocat|downsiz|first ?time|investing|moving ?up|buyers or more sellers/i.test(all) && !/compass/i.test(t)) return 'client_situations'
  if (/compass|brokerage/i.test(t)) return 'brokerage'
  if (/seven days a week/i.test(content)) return 'availability'
  return 'about'
}

interface RawSection {
  heading: string
  lines: string[]
  personal: boolean
}

function sectionsOf(md: string): RawSection[] {
  const out: RawSection[] = []
  let cur: RawSection | null = null
  for (const raw of md.split('\n')) {
    const atx = /^#{1,6}\s+(.+?)\s*$/.exec(raw)
    const boldOnly = /^\*\*([^*]+?)\s*\*\*\s*$/.exec(raw.trim())
    if (atx || boldOnly) {
      cur = { heading: plainLine((atx ?? boldOnly)![1]!), lines: [], personal: false }
      out.push(cur)
      continue
    }
    if (!cur) continue
    if (PERSONAL_EMAIL.test(raw)) cur.personal = true
    // Lines made only of links are buttons ("Explore Our Area"), not facts.
    if (raw.includes('](') && raw.replace(/!?\[[^\]]*\]\([^)]*\)/g, '').replace(/[^A-Za-z]/g, '').length < 3) continue
    const l = plainLine(raw)
    if (!isNoise(l)) cur.lines.push(l)
  }
  return out
}

export function extractSections(captures: SourceCapture[]): KnowledgeRow[] {
  const valid = captures.filter((c) => validCapture(c) && !!c.markdown)
  const plains = new Map(valid.map((c) => [c.url, plainPage(c.markdown!)]))
  const rows: KnowledgeRow[] = []
  for (const c of valid) {
    for (const s of sectionsOf(c.markdown!)) {
      if (s.personal || SKIP_HEADING.test(s.heading)) continue
      // Lines that also appear on another captured page are site chrome.
      const lines = s.lines.filter((l) => l.length < 60 || ![...plains].some(([u, p]) => u !== c.url && p.includes(l)))
      const content = lines.join('\n')
      if (content.length < MIN_CONTENT) continue
      // A verbatim passage: the first long line, or the first lines together for short ones like an address.
      let excerpt = lines.find((l) => l.length >= MIN_CONTENT) ?? ''
      for (let n = 2; !excerpt && n <= lines.length; n++) if (lines.slice(0, n).join('\n').length >= MIN_CONTENT) excerpt = lines.slice(0, n).join('\n')
      const title = humanizeHeading(s.heading)
      rows.push({ title, category: topicOf(title, content), sourceUrl: c.url, content, excerpt, extractedAt: c.capturedAt })
    }
  }
  return rows
}

/** "Posted on July 31, 2018" on blog-style pages. Null when the page shows no date. */
export function postedDate(md: string): Date | null {
  const m = /Posted on ([A-Z][a-z]+ \d{1,2}, \d{4})/.exec(md)
  if (!m) return null
  const d = new Date(`${m[1]} 00:00:00 UTC`)
  return Number.isNaN(d.getTime()) ? null : d
}

export function verifySections(candidates: KnowledgeRow[], captures: SourceCapture[]): { kept: KnowledgeRow[]; dropped: RowIssue[] } {
  const kept: KnowledgeRow[] = []
  const dropped: RowIssue[] = []
  const seen = new Set<string>()
  const plains = new Map(captures.filter((c) => c.markdown).map((c) => [c.url, plainPage(c.markdown!)]))
  candidates.forEach((r, i) => {
    const fail = (check: string, detail: string) => dropped.push({ row: i, check, detail })
    const c = captures.find((x) => x.url === r.sourceUrl)
    const page = plains.get(r.sourceUrl)
    if (!validCapture(c) || !page) return fail('source', 'No timestamped source page for this row')
    if (!r.title?.trim()) return fail('missing_field', 'Title is empty')
    if (!c.markdown!.split('\n').some((l) => /^(#{1,6}\s|\*\*)/.test(l.trim()) && squash(plainLine(l.replace(/^#{1,6}\s+/, ''))) === squash(r.title))) return fail('fabricated_field', `Title "${r.title}" is not a heading on its page`)
    if (!r.excerpt || r.excerpt.length < MIN_CONTENT || !page.includes(r.excerpt)) return fail('fabricated_excerpt', 'Excerpt is not a verbatim passage of its source page')
    const posted = postedDate(c.markdown!)
    if (posted && (Date.parse(c.capturedAt) - posted.getTime()) / 86_400_000 > STALE_AFTER_DAYS) return fail('stale', `Page posted ${posted.toISOString().slice(0, 10)}, more than ${STALE_AFTER_DAYS / 365} years before capture; not used for answers`)
    const missing = r.content.split('\n').find((l) => !page.includes(l))
    if (missing) return fail('fabricated_field', `Content line not on the source page: "${missing.slice(0, 80)}"`)
    if (r.category !== topicOf(r.title, r.content)) return fail('fabricated_field', `Topic "${r.category}" does not follow from the section`)
    if ([...plains].some(([u, p]) => u !== r.sourceUrl && p.includes(r.excerpt))) return fail('boilerplate', 'Passage repeats across pages')
    if (PERSONAL_EMAIL.test(r.content)) return fail('personal_data', 'Contains a personal email address')
    const key = r.excerpt.toLowerCase()
    if (seen.has(key)) return fail('duplicate', 'Same passage as another section')
    seen.add(key)
    kept.push(r)
  })
  return { kept, dropped }
}

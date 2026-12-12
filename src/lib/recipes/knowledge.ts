import type { KnowledgeRow, RowIssue, SourceCapture } from '../../types/index.ts'
import { sameSite } from '../security/url.ts'
import { MAX_SECTION_ROWS, extractSections, verifySections } from './sections.ts'
import { scrapeCapture, isFatal } from './capture.ts'
import { MAX_ROWS, commonChecks, statusFor, validCapture, type Recipe } from './types.ts'

const MAX_PAGES = 5
const MIN_EXCERPT = 80
const MAX_EXCERPT = 400
const SKIP_PATH = /\/(search|tags?|login|signin|signup|register|waitlist|account|cart|checkout|legal|privacy|privacy-policy|terms|terms-of-service|cookies?|cookie-policy|refund-policy|careers|jobs|pricing|blog\/page|changelog\/page)(\/|$)|\.(png|jpe?g|gif|svg|pdf|zip|xml|json)$/i
/** Locale prefixes such as /ko, /zh, /pt-BR are translations of the same page, not new content (live finding). */
const LOCALE_PATH = /^\/[a-z]{2}(?:-[A-Za-z]{2})?(?:\/|$)/
const isDocs = (u: string) => {
  const x = new URL(u)
  return /^docs\./.test(x.hostname) || /^\/(docs|documentation|guides?|reference|help)(\/|$)/.test(x.pathname)
}

export function canonicalUrl(u: string): string | null {
  try {
    const x = new URL(u)
    x.hash = ''
    x.search = ''
    return x.origin + x.pathname.replace(/\/+$/, '')
  } catch {
    return null
  }
}

/** Pick up to five distinct same-site article pages, preferring deeper paths under the docs root. */
/**
 * Pages a customer-facing agent answers from: what is offered, how it works, common questions, how to reach them.
 * Matches a path segment that starts with one of these words, so /faq-about-working-with-us/ counts (live finding).
 * Individual listings are excluded: they change daily and are inventory, not the business's own facts.
 */
export const BUSINESS_FACTS_PATH = /\/(services?|our-services|what-we-do|faqs?|frequently-asked|about|contact|service-areas?|areas?-we-serve|locations?|hours|rates|how-it-works|why-choose|why-us|meet-our|our-team|selling-your-home|buying-a-|sell-your-|buy-your-|financing|process)(?:[-/]|$)/i
/** Never knowledge pages on a business site: inventory, archives and indexes (live finding on a brokerage site). */
const CUSTOMER_SKIP_PATH = /\/(listings?|properties|property|homes-for-sale|category|tag|author|page|feed|our-sold-listings|our-featured-listings)(\/|$)/i

export function selectArticleUrls(root: string, urls: string[], limit = MAX_PAGES, purpose: 'docs' | 'customer_site' = 'docs'): string[] {
  const rootCanon = canonicalUrl(root)
  const out: string[] = []
  const seen = new Set<string>(rootCanon ? [rootCanon] : [])
  const scored = urls
    .map((u) => canonicalUrl(u))
    .filter((u): u is string => !!u && sameSite(u, root) && !SKIP_PATH.test(new URL(u).pathname) && !LOCALE_PATH.test(new URL(u).pathname))
    .filter((u) => purpose !== 'customer_site' || !CUSTOMER_SKIP_PATH.test(new URL(u).pathname))
    .map((u) => ({
      u,
      depth: new URL(u).pathname.split('/').filter(Boolean).length,
      underRoot: rootCanon ? u.startsWith(rootCanon) : false,
      // On a business site, /guide/ and /help/ are marketing articles, not product documentation.
      docs: purpose === 'docs' && isDocs(u),
      facts: BUSINESS_FACTS_PATH.test(new URL(u).pathname),
    }))
    .filter((x) => x.depth >= 1 || (x.docs && x.u !== rootCanon))
    // Documentation first (a docs subdomain the homepage never linked to still counts), then business-facts pages
    // (services, FAQ, service areas; what a customer's calling agent needs), then pages under the root.
    .sort((a, b) => Number(b.docs) - Number(a.docs) || Number(b.facts) - Number(a.facts) || Number(b.underRoot) - Number(a.underRoot) || a.depth - b.depth || a.u.localeCompare(b.u))
  for (const { u } of scored) {
    if (seen.has(u)) continue
    seen.add(u)
    out.push(u)
    if (out.length >= limit) break
  }
  return out
}

function isNavLine(line: string): boolean {
  const s = line.trim()
  if (!s) return true
  const stripped = s.replace(/!?\[[^\]]*\]\([^)]*\)/g, '').replace(/[\s*|>#•·\-–—]/g, '')
  return stripped.length < 3
}

/** Paragraphs of prose: not headings, lists, tables, code, or link-only lines. */
function proseParagraphs(md: string): string[] {
  const blocks = md.replace(/```[\s\S]*?```/g, '\n\n').split(/\n\s*\n/)
  return blocks
    .map((b) => b.trim())
    .filter((b) => b && !/^(#|[-*+]\s|\d+\.\s|\||>|<)/.test(b) && !b.split('\n').every(isNavLine))
    // Underlined (setext) headings and skip-links are page chrome, not prose (live Mintlify and landing pages).
    .filter((b) => !b.split('\n').some((l) => /^\s*[=-]{3,}\s*$/.test(l)) && !/\[Skip to (main )?content\]/i.test(b))
    .filter((b) => {
      const linkChars = (b.match(/\[[^\]]*\]\([^)]*\)/g) ?? []).join('').length
      return linkChars / b.length < 0.3
    })
}

/** Longest verbatim prefix of a paragraph that ends at a sentence boundary within the limit. */
function verbatimExcerpt(p: string): string | null {
  const single = p.split('\n')[0]!.trim()
  const base = single.length >= MIN_EXCERPT ? single : p
  if (base.length <= MAX_EXCERPT) return base.length >= MIN_EXCERPT ? base : null
  const window = base.slice(0, MAX_EXCERPT)
  const end = Math.max(window.lastIndexOf('. '), window.lastIndexOf('.\n'))
  const cut = end >= MIN_EXCERPT ? window.slice(0, end + 1) : null
  return cut
}

function titleOf(md: string, url: string): string {
  // First level-1/2 heading, ATX ("# Title") or setext ("Title" underlined with ===), whichever comes first.
  const atx = /^#{1,2}\s+(.+)$/m.exec(md)
  const setext = /^((?:[^\n#>*\-\s][^\n]*\n)+)=+\s*$/m.exec(md)
  const h = atx && setext ? (atx.index < setext.index ? atx : setext) : (atx ?? setext)
  if (h) return h[1]!.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim()
  const seg = new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? new URL(url).hostname
  return seg.replace(/[-_]+/g, ' ')
}

function categoryOf(url: string): string {
  const segs = new URL(url).pathname.split('/').filter(Boolean)
  const skip = new Set(['docs', 'doc', 'documentation', 'en', 'v1', 'v2', 'latest', 'guide', 'guides'])
  return (segs.find((s, i) => i < segs.length - 1 && !skip.has(s)) ?? segs[0] ?? 'general').replace(/[-_]+/g, ' ')
}

export function extractKnowledge(captures: SourceCapture[], purpose: 'docs' | 'customer_site' = 'docs'): KnowledgeRow[] {
  if (purpose === 'customer_site') return extractSections(captures)
  const rows: KnowledgeRow[] = []
  const valid = captures.filter((c) => validCapture(c) && !!c.markdown)
  // Paragraphs that appear on more than one captured page are site chrome (live docs, 2026-12-12), not content.
  const seenOn = new Map<string, number>()
  for (const c of valid) for (const p of new Set(proseParagraphs(c.markdown!))) seenOn.set(p, (seenOn.get(p) ?? 0) + 1)
  for (const c of valid) {
    const paras = proseParagraphs(c.markdown!).filter((p) => valid.length < 2 || (seenOn.get(p) ?? 0) < 2)
    const excerpt = paras.map(verbatimExcerpt).find((x): x is string => !!x)
    if (!excerpt) continue
    rows.push({
      title: titleOf(c.markdown!, c.url),
      category: categoryOf(c.url),
      sourceUrl: c.url,
      content: paras.join('\n\n').slice(0, 1200),
      excerpt,
      extractedAt: c.capturedAt,
    })
  }
  return rows
}

export function verifyKnowledge(candidates: KnowledgeRow[], captures: SourceCapture[], purpose: 'docs' | 'customer_site' = 'docs') {
  if (purpose === 'customer_site') return verifyCustomerSite(candidates, captures)
  const kept: KnowledgeRow[] = []
  const dropped: RowIssue[] = []
  const seenUrl = new Set<string>()
  const seenExcerpt = new Set<string>()
  candidates.forEach((r, i) => {
    const fail = (check: string, detail: string) => dropped.push({ row: i, check, detail })
    const c = captures.find((x) => x.url === r.sourceUrl)
    if (!validCapture(c) || !c.markdown) return fail('source', 'No timestamped source page for this row')
    if (!r.title?.trim()) return fail('missing_field', 'Title is empty')
    if (!r.excerpt?.trim() || r.excerpt.trim().length < MIN_EXCERPT) return fail('short_excerpt', `Excerpt shorter than ${MIN_EXCERPT} characters`)
    if (!c.markdown.includes(r.excerpt)) return fail('fabricated_excerpt', 'Excerpt is not a verbatim passage of its source page')
    if (r.title !== titleOf(c.markdown, c.url)) return fail('fabricated_field', `Title "${r.title}" is not this page's heading`)
    if (r.category !== categoryOf(c.url)) return fail('fabricated_field', `Category "${r.category}" does not follow from the page URL`)
    if (r.content && !r.content.split('\n\n').every((p) => !p.trim() || c.markdown!.includes(p.trim().slice(0, 200)))) return fail('fabricated_field', 'Content includes text that is not on the source page')
    const canon = canonicalUrl(r.sourceUrl) ?? r.sourceUrl
    if (seenUrl.has(canon)) return fail('duplicate', 'Duplicate page')
    const norm = r.excerpt.replace(/\s+/g, ' ').trim().toLowerCase()
    if (seenExcerpt.has(norm)) return fail('duplicate', 'Same passage as another page')
    // A passage that appears on another captured page is site boilerplate, not article content.
    if (captures.some((o) => o.url !== r.sourceUrl && o.markdown?.includes(r.excerpt))) return fail('boilerplate', 'Passage repeats across pages, likely navigation or footer text')
    seenUrl.add(canon)
    seenExcerpt.add(norm)
    kept.push(r)
  })
  const final = kept.slice(0, MAX_ROWS)
  const status = statusFor(final.length, candidates.length, captures.some(validCapture))
  const checks = [
    ...commonChecks(captures, final.length, candidates.length),
    { id: 'verbatim_excerpts', passed: !dropped.some((d) => d.check === 'fabricated_excerpt'), detail: 'Every excerpt copied word for word from its source page' },
    { id: 'no_boilerplate', passed: !dropped.some((d) => d.check === 'boilerplate'), detail: 'No passage repeated across pages' },
  ]
  const summary =
    status === 'INSUFFICIENT_EVIDENCE' ? 'No readable documentation articles were found' : `${final.length} source-linked knowledge records from ${new Set(final.map((r) => r.sourceUrl)).size} pages`
  return { status, rows: final, dropped, checks, summary }
}

export const knowledgeRecipe: Recipe<KnowledgeRow> = {
  id: 'knowledge',
  label: 'Structured website knowledge',
  audience: 'AI agents, assistants, knowledge platforms, documentation products and AI search',
  sampleWork: 'a source-linked knowledge dataset built from public documentation pages',
  columns: ['title', 'category', 'sourceUrl', 'excerpt', 'content', 'extractedAt'],
  async collect({ client, prospectId, targets, now, purpose = 'docs' }) {
    const requests: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }> = []
    const captures: SourceCapture[] = []
    const notes: string[] = []
    const root = targets[0]
    if (!root) return { captures, requests, notes: ['No documentation URL to start from'] }
    // Pages a person chose come first and are never replaced by the selector.
    const pinned = purpose === 'customer_site' ? [...new Set(targets.slice(1).map((u) => canonicalUrl(u)).filter((u): u is string => !!u && sameSite(u, root)))].slice(0, MAX_PAGES) : []
    let urls: string[] = []
    if (pinned.length < MAX_PAGES) {
      try {
        // Business sites are mostly blog posts; ask for more URLs so the few fact pages are in the list.
        const body = { url: root, top_n: purpose === 'customer_site' ? 500 : 40 }
        requests.push({ method: 'POST', path: '/v1/maps', body })
        urls = (await client.map(body, { prospectId })).urls
      } catch (e) {
        if (isFatal(e)) throw e
        notes.push(`Map failed for ${root}: ${(e as Error).message}`)
      }
    }
    const chosen = selectArticleUrls(root, urls, MAX_PAGES, purpose).filter((u) => !pinned.includes(u))
    let pages = [...pinned, ...chosen].slice(0, MAX_PAGES)
    if (pages.length === 0) pages = [root]
    for (const url of pages) {
      try {
        captures.push(await scrapeCapture(client, url, ['markdown'], prospectId, now, requests))
      } catch (e) {
        if (isFatal(e)) throw e
        notes.push(`Could not capture ${url}: ${(e as Error).message}`)
      }
    }
    return { captures, requests, notes }
  },
  extract: extractKnowledge,
  verify: verifyKnowledge,
}

/** Customer-site mode: one verified record per section a caller could ask about. */
function verifyCustomerSite(candidates: KnowledgeRow[], captures: SourceCapture[]) {
  const { kept, dropped } = verifySections(candidates, captures)
  const final = kept.slice(0, MAX_SECTION_ROWS)
  const status = statusFor(final.length, candidates.length, captures.some(validCapture))
  const checks = [
    ...commonChecks(captures, final.length, candidates.length),
    { id: 'verbatim_excerpts', passed: !dropped.some((d) => d.check === 'fabricated_excerpt' || d.check === 'fabricated_field'), detail: 'Every line copied word for word from its source page' },
    { id: 'no_boilerplate', passed: !dropped.some((d) => d.check === 'boilerplate'), detail: 'Text repeated on every page is not counted as a fact' },
    { id: 'no_personal_contacts', passed: !final.some((r) => /@/.test(r.content)), detail: "Sections with individual agents' email addresses are left out" },
    { id: 'stale_pages_excluded', passed: true, detail: `${dropped.filter((d) => d.check === 'stale').length} sections from pages posted more than 3 years before capture were left out (they are not errors)` },
  ]
  const summary = status === 'INSUFFICIENT_EVIDENCE' ? 'No business facts found on the captured pages' : `${final.length} source-linked knowledge sections from ${new Set(final.map((r) => r.sourceUrl)).size} pages of a customer-type website`
  return { status, rows: final, dropped, checks, summary }
}

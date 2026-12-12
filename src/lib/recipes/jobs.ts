import * as cheerio from 'cheerio'
import type { Element } from 'domhandler'
import type { JobRow, RowIssue, SourceCapture } from '../../types/index.ts'
import { scrapeCapture, isFatal } from './capture.ts'
import { textOf } from './dom.ts'
import { MAX_ROWS, commonChecks, statusFor, validCapture, type Recipe } from './types.ts'

export type BoardProvider = 'lever' | 'greenhouse' | 'unknown'

export function boardProvider(url: string): BoardProvider {
  try {
    const h = new URL(url).hostname
    if (h === 'jobs.lever.co' || h === 'jobs.eu.lever.co') return 'lever'
    if (h === 'boards.greenhouse.io' || h === 'job-boards.greenhouse.io' || h === 'job-boards.eu.greenhouse.io') return 'greenhouse'
  } catch {
    /* fall through */
  }
  return 'unknown'
}

function boardCompany(url: string): string {
  try {
    const seg = new URL(url).pathname.split('/').filter(Boolean)[0] ?? ''
    return seg.replace(/[-_]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) || new URL(url).hostname
  } catch {
    return url
  }
}

const t = (s: string | undefined | null) => (s ?? '').replace(/\s+/g, ' ').trim()

/** Only explicit statements set remote status. "Remote" inside a location counts as explicit. */
function explicitRemote(workplace: string, location: string): JobRow['remote'] {
  const s = `${workplace} ${location}`.toLowerCase()
  if (/\bhybrid\b/.test(s)) return 'hybrid'
  if (/\bremote\b/.test(s)) return 'remote'
  if (/\bon-?site\b|\bin office\b/.test(s)) return 'onsite'
  return null
}

const SALARY = /(?:[£€$₹]|USD|EUR|GBP)\s?\d[\d,]*(?:\.\d+)?\s?[kK]?(?:\s?[–—-]\s?(?:[£€$₹]|USD|EUR|GBP)?\s?\d[\d,]*(?:\.\d+)?\s?[kK]?)?/
const CLOSED = /no longer (?:accepting|available|open)|position (?:has been )?filled|job (?:is )?closed|this job has expired/i

function abs(href: string | undefined, base: string): string | null {
  if (!href) return null
  try {
    const u = new URL(href, base)
    u.hash = ''
    return u.toString()
  } catch {
    return null
  }
}

/** Each job comes from one listing block, so its fields cannot cross listings. */
export function jobBlocks($: cheerio.CheerioAPI, provider: BoardProvider): Element[] {
  if (provider === 'lever') return $('.posting').toArray()
  if (provider === 'greenhouse') return $('tr.job-post, div.opening').toArray()
  return []
}

function rowFromBlock($: cheerio.CheerioAPI, el: Element, provider: BoardProvider, c: SourceCapture): JobRow | null {
  const b = $(el)
  let title = '', href: string | undefined, location = '', team = '', commitment = '', workplace = ''
  if (provider === 'lever') {
    const a = b.find('a.posting-title').first()
    href = a.attr('href')
    title = t(b.find('[data-qa="posting-name"]').first().text() || a.find('h5').first().text())
    location = t(b.find('.sort-by-location, .location').first().text())
    // Live board (Palantir, 2026-12-12): the department is the group heading above the postings.
    team = t(b.find('.sort-by-team, .department').first().text()) || t(b.closest('.postings-group').find('.posting-category-title').first().text())
    commitment = t(b.find('.sort-by-commitment, .commitment').first().text())
    workplace = t(b.find('.workplaceTypes').first().text())
  } else {
    const a = b.find('a[href]').first()
    href = a.attr('href')
    if (b.is('tr')) {
      const ps = a.find('p')
      // Live board (2026-12-12): titles can carry a "New" badge inside the title paragraph. Drop it.
      const titleEl = ps.first().clone()
      titleEl.find('.tag-container, .tag-text').remove()
      title = t(titleEl.text())
      location = t(b.find('.body--metadata').first().text() || ps.eq(1).text())
      team = t(b.closest('.job-posts--table--department').find('h3').first().text())
    } else {
      title = t(a.text())
      location = t(b.find('.location').first().text())
    }
  }
  const jobUrl = abs(href, c.url)
  if (!title || !jobUrl) return null
  const blockText = textOf(el)
  const salary = SALARY.exec(blockText)
  return {
    company: boardCompany(c.url),
    title,
    location,
    remote: explicitRemote(workplace, location),
    department: team || null,
    employmentType: commitment ? commitment.replace(/[\s/]+$/, '') : null,
    salary: salary ? salary[0] : null,
    jobUrl,
    sourceUrl: c.url,
    extractedAt: c.capturedAt,
  }
}

export function extractJobs(captures: SourceCapture[]): JobRow[] {
  const rows: JobRow[] = []
  for (const c of captures) {
    if (!validCapture(c) || !c.html) continue
    const provider = boardProvider(c.url)
    const $ = cheerio.load(c.html)
    for (const el of jobBlocks($, provider)) {
      const r = rowFromBlock($, el, provider, c)
      if (r) rows.push(r)
    }
  }
  return rows
}

/** Re-finds the listing block by its job link and checks that title and location sit inside that same block. */
export function verifyJobs(candidates: JobRow[], captures: SourceCapture[]) {
  const kept: JobRow[] = []
  const dropped: RowIssue[] = []
  const seen = new Set<string>()
  const doms = new Map<string, cheerio.CheerioAPI>()
  candidates.forEach((r, i) => {
    const fail = (check: string, detail: string) => dropped.push({ row: i, check, detail })
    const c = captures.find((x) => x.url === r.sourceUrl)
    if (!validCapture(c) || !c.html) return fail('source', 'No timestamped source page for this row')
    if (!r.title?.trim()) return fail('missing_field', 'Job title is empty')
    if (!r.location?.trim()) return fail('missing_field', `"${r.title}" has no stated location`)
    let canonical: string
    try {
      const u = new URL(r.jobUrl)
      if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error()
      canonical = u.origin + u.pathname.replace(/\/+$/, '')
    } catch {
      return fail('invalid_url', `Invalid job URL for "${r.title}"`)
    }
    if (seen.has(canonical)) return fail('duplicate', `Duplicate listing "${r.title}"`)
    seen.add(canonical)
    if (/\/apply\/?$/.test(canonical)) return fail('application_form', 'Application form, not a listing')
    if (!doms.has(c.url)) doms.set(c.url, cheerio.load(c.html))
    const $ = doms.get(c.url)!
    const blocks = jobBlocks($, boardProvider(c.url)).filter((el) =>
      $(el).find('a[href]').toArray().some((a) => abs($(a).attr('href'), c.url)?.replace(/\/+$/, '') === canonical),
    )
    if (blocks.length !== 1) return fail('association', `Found ${blocks.length} listing blocks linking to this job, expected 1`)
    const text = textOf(blocks[0]!)
    if (!text.includes(r.title)) return fail('association', `Title "${r.title}" is not in the listing it links to`)
    if (!text.includes(r.location)) return fail('association', `Location "${r.location}" is not in the listing for "${r.title}"`)
    if (r.salary && !text.includes(r.salary)) return fail('fabricated_field', `Salary "${r.salary}" is not shown in the listing`)
    if (r.employmentType && !text.includes(r.employmentType)) return fail('fabricated_field', `Employment type "${r.employmentType}" is not shown in the listing`)
    if (r.department) {
      // Department may sit in the listing itself (Lever) or in the section heading above it (Greenhouse).
      const section =
        t($(blocks[0]!).closest('.job-posts--table--department').find('h3').first().text()) ||
        t($(blocks[0]!).closest('.postings-group').find('.posting-category-title').first().text())
      if (!text.includes(r.department) && section !== r.department) return fail('fabricated_field', `Department "${r.department}" is not shown for this listing`)
    }
    if (r.company !== boardCompany(c.url)) return fail('fabricated_field', `Company "${r.company}" does not match the board`)
    if (r.remote && !new RegExp(r.remote === 'onsite' ? 'on-?site|in office' : r.remote, 'i').test(text)) return fail('inferred_field', `Remote status "${r.remote}" is not stated in the listing`)
    if (CLOSED.test(text)) return fail('closed', `"${r.title}" appears closed`)
    kept.push(r)
  })
  const final = kept.slice(0, MAX_ROWS)
  const status = statusFor(final.length, candidates.length, captures.some(validCapture))
  const checks = [
    ...commonChecks(captures, final.length, candidates.length),
    { id: 'field_association', passed: !dropped.some((d) => d.check === 'association'), detail: 'Each title and location found inside the listing its link points to' },
    { id: 'no_inferred_fields', passed: !dropped.some((d) => d.check === 'inferred_field' || d.check === 'fabricated_field'), detail: 'Remote status and salary only when the listing states them' },
  ]
  const summary =
    status === 'INSUFFICIENT_EVIDENCE'
      ? 'The board was reachable but listed no open roles we could read'
      : `${final.length} verified open roles of ${candidates.length} extracted`
  return { status, rows: final, dropped, checks, summary }
}

export const jobsRecipe: Recipe<JobRow> = {
  id: 'jobs',
  label: 'Structured job listings',
  audience: 'Recruitment platforms, job boards and hiring intelligence products',
  sampleWork: 'a structured dataset of open roles with titles, locations and links back to each listing',
  columns: ['company', 'title', 'location', 'remote', 'department', 'employmentType', 'salary', 'jobUrl', 'sourceUrl', 'extractedAt'],
  async collect({ client, prospectId, targets, now }) {
    const requests: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }> = []
    const captures: SourceCapture[] = []
    const notes: string[] = []
    for (const url of targets.filter((u) => boardProvider(u) !== 'unknown').slice(0, 2)) {
      try {
        captures.push(await scrapeCapture(client, url, ['html', 'markdown'], prospectId, now, requests))
      } catch (e) {
        if (isFatal(e)) throw e
        notes.push(`Could not capture ${url}: ${(e as Error).message}`)
      }
    }
    if (captures.length === 0 && targets.length) notes.push('No supported job board (Lever or Greenhouse) among the targets')
    return { captures, requests, notes }
  },
  extract: extractJobs,
  verify: verifyJobs,
}

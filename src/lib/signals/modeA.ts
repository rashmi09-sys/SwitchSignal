import type { ComplaintTest, Signal } from '../../types/index.ts'
import type { OlostepClient } from '../olostep/client.ts'
import { OlostepError } from '../olostep/errors.ts'
import { isFatal } from '../recipes/capture.ts'
import { classifyIssue, complaintTest, failureUrls } from './github.ts'

/**
 * Mode A: competitor pain discovery from public GitHub issues, fetched through Olostep.
 *
 * Discovery reads GitHub's normal issue search page, because Olostep returned empty content for
 * api.github.com JSON in live tests (2026-12-12). Every step is recorded as observation, interpretation
 * and action, and a lead is only eligible for outreach when the author is publicly tied to a company,
 * the issue is open and fresh, no fix is in progress, and an Olostep re-test of the reported page worked.
 */

export interface IssueListItem {
  number: number
  title: string
  url: string
  author: string
  openedAt: string | null
  updatedAt: string | null
  labels: string[]
}

export interface IssuePage {
  url: string
  title: string
  state: 'open' | 'closed' | 'unknown'
  author: string | null
  openedAt: string | null
  body: string
  linkedPullRequests: string[]
  selfHosted: boolean
}

export interface AuthorProfile {
  login: string
  url: string
  name: string | null
  /** Only an explicit organization link or @handle counts. A bare location is never treated as a company. */
  company: string | null
  companyEvidence: string | null
  website: string | null
}

export type ModeADecision = 'QUALIFIED' | 'REVIEW_ONLY' | 'REJECTED'

export interface CompetitorOpportunity {
  issue: IssueListItem
  page: IssuePage | null
  profile: AuthorProfile | null
  signal: Signal | null
  test: ComplaintTest | null
  decision: ModeADecision
  /** Every reason, in plain language. A REJECTED record keeps all of them, not just the first. */
  reasons: string[]
  outreachAllowed: boolean
  capturedAt: string
  /** How the issue was chosen for a full read: by the screening rules or manually. */
  triage?: string
  /** Technical proof, business relevance and buying intent, kept apart (Phase 2C). */
  assessment?: ModeAAssessment
}

/** The Mode A version of the three questions. Never added together. */
export interface ModeAAssessment {
  technicalProof: { status: 'VERIFIED' | 'FAILED' | 'NOT_RUN' | 'NOT_TESTABLE'; summary: string }
  /** Is there a named company for whom the competitor's failure has a cost? */
  businessRelevance: { level: 'strong' | 'moderate' | 'weak' | 'none'; why: string }
  buyingIntent: { level: 'explicit' | 'indirect' | 'none'; evidence: string[]; note: string }
}

export function assessModeA(rec: CompetitorOpportunity): ModeAAssessment {
  const s = rec.signal
  const t = rec.test
  const technicalProof: ModeAAssessment['technicalProof'] = !s?.technicallyTestable
    ? { status: 'NOT_TESTABLE', summary: 'The report names no public page that could be re-tested.' }
    : !t?.ourTest
      ? { status: 'NOT_RUN', summary: 'Re-test not run.' }
      : { status: t.outcome === 'VERIFIED' ? 'VERIFIED' : 'FAILED', summary: t.observedResult ?? t.outcome }
  const named = !!rec.profile && !!s && s.identityConfidence !== 'none'
  const businessRelevance: ModeAAssessment['businessRelevance'] = named
    ? { level: rec.page?.selfHosted ? 'weak' : 'strong', why: rec.page?.selfHosted ? 'A named company, but it self-hosts; a maintainer fix is the likely path.' : 'A named company depends on the failing extraction in its own product.' }
    : { level: 'none', why: rec.profile ? "The author's public profile names no company." : 'No company association was checked or found.' }
  const cat = s?.category
  const buyingIntent: ModeAAssessment['buyingIntent'] =
    cat === 'A_explicit_switching_intent'
      ? { level: 'explicit', evidence: [rec.issue.url], note: 'The author says they are looking for an alternative or switching.' }
      : cat === 'B_active_technical_pain' || cat === 'C_commercial_friction'
        ? { level: 'indirect', evidence: [rec.issue.url], note: 'Reported pain or cost friction. Not the same as wanting to switch.' }
        : { level: 'none', evidence: [], note: 'No statement of demand in the report.' }
  return { technicalProof, businessRelevance, buyingIntent }
}

export interface ModeARun {
  competitorRepo: string
  query: string
  listUrl: string
  startedAt: string
  finishedAt: string
  /** The issue count GitHub reported for the query, when shown. */
  totalMatching: number | null
  examined: CompetitorOpportunity[]
  counts: { examined: number; qualified: number; reviewOnly: number; rejected: number; proofsRun: number }
  notes: string[]
}

const MONTHS: Record<string, number> = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 }
function githubDate(s: string | undefined): string | null {
  const m = s ? /([A-Z][a-z]{2}) (\d{1,2}), (\d{4})/.exec(s) : null
  if (!m || MONTHS[m[1]!] === undefined) return null
  return new Date(Date.UTC(Number(m[3]), MONTHS[m[1]!]!, Number(m[2]))).toISOString()
}

const unescapeMd = (s: string) => s.replace(/\\([\\[\]_*`#])/g, '$1').trim()

export function issueSearchUrl(repo: string, query: string): string {
  const q = `is:issue state:open sort:updated-desc ${query}`.trim()
  return `https://github.com/${repo}/issues?q=${encodeURIComponent(q)}`
}

/** Parses GitHub's issue search page as Olostep returns it in markdown. */
export function parseIssueList(markdown: string, repo: string): { items: IssueListItem[]; total: number | null } {
  const items: IssueListItem[] = []
  const re = new RegExp(String.raw`###\s+\[(.+?)\]\((https://github\.com/${repo.replace('/', '\\/')}/issues/(\d+))\)([\s\S]*?)(?=\n\*\s+###|\n\*\*ProTip|$)`, 'g')
  for (const m of markdown.matchAll(re)) {
    const tail = m[4] ?? ''
    const meta = /Filter by author (\S+) opened on ([A-Z][a-z]{2} \d{1,2}, \d{4})(?: · Updated on ([A-Z][a-z]{2} \d{1,2}, \d{4}))?/.exec(tail)
    const labels = tail
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.includes('·') && !/^\d+$/.test(l) && !l.startsWith('!['))
    items.push({
      number: Number(m[3]),
      title: unescapeMd(m[1]!),
      url: m[2]!,
      author: meta?.[1] ?? '',
      openedAt: githubDate(meta?.[2]),
      updatedAt: githubDate(meta?.[3] ?? meta?.[2]),
      labels,
    })
  }
  const total = /Open\s+(\d+)\s+\(\d+\)/.exec(markdown)
  return { items, total: total ? Number(total[1]) : null }
}

const SELF_HOSTED = /\bself-?host(ed|ing)?\b|firecrawl-local|\bFIRECRAWL_CLOUD=off\b|docker|kubernetes|helm chart/i

/** Parses one issue page. The body is the text between "Issue body actions" and the activity section. */
export function parseIssuePage(markdown: string, url: string): IssuePage {
  const titleLine = markdown.split('\n').find((l) => l.trim()) ?? ''
  const title = unescapeMd(titleLine.replace(/\s+#\d+\s*$/, '').replace(/ · Issue #\d+ · .*$/, ''))
  const head = markdown.slice(0, 2500)
  const state: IssuePage['state'] = /\n(Open)\n/.test(head) ? 'open' : /\n(Closed|Completed|Not planned)\n/.test(head) ? 'closed' : 'unknown'
  const author = /\]\(https:\/\/github\.com\/([A-Za-z0-9-]+)\)\s*\n+\s*opened/.exec(markdown)?.[1] ?? null
  const openedAt = githubDate(/opened \[on ([A-Z][a-z]{2} \d{1,2}, \d{4})\]/.exec(markdown)?.[1])
  const start = markdown.indexOf('Issue body actions')
  const endCandidates = ['\nActivity\n', '\nMetadata\n'].map((k) => markdown.indexOf(k, start)).filter((i) => i > start)
  const body = start >= 0 ? markdown.slice(start + 'Issue body actions'.length, endCandidates.length ? Math.min(...endCandidates) : undefined).trim() : ''
  const prs = [...new Set([...head.matchAll(/\]\((https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+)\)/g)].map((m) => m[1]!))]
  return { url, title, state, author, openedAt, body, linkedPullRequests: prs, selfHosted: SELF_HOSTED.test(`${title}\n${body}`) }
}

/**
 * Parses a public GitHub profile. A company is recorded only from an explicit organization link
 * ([@org](...)) or an "@org" item; plain profile lines could be a location and are not guessed at.
 */
export function parseProfile(markdown: string, login: string): AuthorProfile {
  const nameLine = new RegExp(String.raw`^(.+?)\s+${login}\s*$`, 'm').exec(markdown)
  const org = /\[@([A-Za-z0-9-]+)\]\((?:https:\/\/github\.com)?\/([A-Za-z0-9-]+)\)/.exec(markdown)
  const atItem = /^\*\s+@([A-Za-z0-9-]+)\s*$/m.exec(markdown)
  const site = /^\*\s+\[?(https?:\/\/[^\s\])]+)/m.exec(markdown)
  const website = site?.[1] ?? null
  // A company's own account: the login equals its website's domain name (live: PodWarden -> podwarden.com).
  let ownSite: string | null = null
  if (website) {
    try {
      const host = new URL(website).hostname.replace(/^www\./, '')
      if (host.split('.')[0]!.toLowerCase() === login.toLowerCase()) ownSite = host
    } catch {
      /* not a URL */
    }
  }
  const company = org?.[1] ?? atItem?.[1] ?? ownSite
  const companyEvidence = org?.[1] || atItem?.[1]
    ? `Organization link @${company} on https://github.com/${login}`
    : ownSite
      ? `The account ${login} lists its own website ${ownSite} (account name matches the domain)`
      : null
  return {
    login,
    url: `https://github.com/${login}`,
    name: nameLine?.[1]?.replace(/^#+\s*/, '').trim() ?? null,
    company,
    companyEvidence,
    website,
  }
}

const NO_RESULTS = /no (job )?(postings|results|openings|products) (are )?(currently )?(available|found|open)|nothing (was )?found/i
const BLOCKED = /access denied|captcha|verify you are human|attention required|cloudflare ray id|403 forbidden/i
const NOT_FOUND = /^\s*#?\s*(404|not found|page not found)\b/im

/** Judges an Olostep re-test of a reported page. It never claims more than the capture shows. */
export function assessReTest(markdown: string | null, status: number | null): { outcome: ComplaintTest['outcome']; observed: string } {
  const len = markdown?.trim().length ?? 0
  if (status !== null && (status < 200 || status >= 300)) return { outcome: 'FAILED', observed: `Olostep got HTTP ${status} for the page.` }
  if (!len) return { outcome: 'FAILED', observed: 'Olostep returned no content for the page.' }
  if (BLOCKED.test(markdown!)) return { outcome: 'FAILED', observed: 'Olostep reached a block or challenge page.' }
  if (NOT_FOUND.test(markdown!.slice(0, 400))) return { outcome: 'FAILED', observed: 'Olostep received a not-found page.' }
  if (NOT_FOUND.test(markdown!) === false && NO_RESULTS.test(markdown!))
    return { outcome: 'INCONCLUSIVE', observed: `Olostep rendered the page (${len} characters, status ${status ?? 'unknown'}), but the page itself says there is nothing to extract right now, so the reported extraction cannot be compared.` }
  if (len < 200) return { outcome: 'INCONCLUSIVE', observed: `Olostep returned only ${len} characters.` }
  return { outcome: 'VERIFIED', observed: `Olostep returned the page with ${len} characters of content and status ${status ?? 'unknown'}.` }
}

export interface ModeAOptions {
  client: OlostepClient
  repo: string
  query: string
  /** Issues to open in detail. Each costs a scrape; profiles and re-tests add more. */
  maxIssues: number
  now?: () => Date
}

const FRESH_DAYS = 120

/** Discovery -> issue pages -> author profiles -> classification -> re-test -> qualification. */
export async function runModeA(o: ModeAOptions): Promise<ModeARun> {
  const now = o.now ?? (() => new Date())
  const startedAt = now().toISOString()
  const listUrl = issueSearchUrl(o.repo, o.query)
  const notes: string[] = []
  const list = await o.client.scrape({ url_to_scrape: listUrl, formats: ['markdown'], wait_before_scraping: 3000 }, { prospectId: 'modeA' })
  const { items, total } = parseIssueList(list.result.markdown_content ?? '', o.repo)
  if (!items.length) notes.push('The issue search page returned no parsable issues.')
  const examined: CompetitorOpportunity[] = []

  let proofsRun = 0
  for (const issue of items.slice(0, o.maxIssues)) {
    const r = await examineIssue(o.client, issue, now)
    examined.push(r.record)
    proofsRun += r.proofRan ? 1 : 0
    if (r.fatal) {
      notes.push(r.fatal)
      break
    }
  }
  const count = (d: ModeADecision) => examined.filter((x) => x.decision === d).length
  return {
    competitorRepo: o.repo,
    query: o.query,
    listUrl,
    startedAt,
    finishedAt: now().toISOString(),
    totalMatching: total,
    examined,
    counts: { examined: examined.length, qualified: count('QUALIFIED'), reviewOnly: count('REVIEW_ONLY'), rejected: count('REJECTED'), proofsRun },
    notes,
  }
}

/** Issue page -> classification -> (profile) -> (Olostep re-test) -> qualification, for one issue. */
export async function examineIssue(client: OlostepClient, issue: IssueListItem, now: () => Date, triage = 'rules'): Promise<{ record: CompetitorOpportunity; proofRan: boolean; fatal: string | null }> {
  const rec: CompetitorOpportunity = { issue, page: null, profile: null, signal: null, test: null, decision: 'REJECTED', reasons: [], outreachAllowed: false, capturedAt: now().toISOString(), triage }
  let proofRan = false
  try {
    const p = await client.scrape({ url_to_scrape: issue.url, formats: ['markdown'] }, { prospectId: 'modeA' })
    rec.page = parseIssuePage(p.result.markdown_content ?? '', issue.url)
    rec.signal = classifyIssue(
      { url: issue.url, title: rec.page.title || issue.title, body: rec.page.body, state: rec.page.state === 'closed' ? 'closed' : 'open', createdAt: rec.page.openedAt ?? issue.openedAt, updatedAt: issue.updatedAt, capturedAt: rec.capturedAt },
      now(),
    )
    const cheapRejections = preProfileRejections(rec, now())
    const worthProfiling = rec.signal.technicallyTestable || rec.signal.category === 'A_explicit_switching_intent'
    const login = rec.page.author ?? issue.author
    // Only spend on a profile when nothing else has already ruled the issue out.
    if (!cheapRejections.length && worthProfiling && login) {
      const prof = await client.scrape({ url_to_scrape: `https://github.com/${login}`, formats: ['markdown'] }, { prospectId: 'modeA' })
      rec.profile = parseProfile(prof.result.markdown_content ?? '', login)
      if (rec.profile.company) {
        rec.signal.companyAssociation = { company: rec.profile.company, evidence: rec.profile.companyEvidence }
        rec.signal.identityConfidence = 'probable'
      }
    }
    // Re-test only when the author is tied to a company: a re-test cannot rescue a lead with no one to contact.
    const url = rec.signal.technicallyTestable ? firstTestableUrl(rec.page.body) : null
    if (url && !cheapRejections.length && rec.signal.identityConfidence !== 'none') {
      const r = await client.scrape({ url_to_scrape: url, formats: ['markdown'] }, { prospectId: 'modeA' })
      proofRan = true
      const a = assessReTest(r.result.markdown_content ?? null, r.result.page_metadata?.status_code ?? null)
      rec.test = complaintTest(rec.signal, { ran: `Olostep scrape of ${url} (markdown) on ${now().toISOString().slice(0, 10)}`, observed: a.observed, outcome: a.outcome })
    } else {
      rec.test = complaintTest(rec.signal, null)
    }
    qualify(rec, now())
    return { record: rec, proofRan, fatal: null }
  } catch (e) {
    if (isFatal(e)) {
      rec.reasons.push(`Not finished: ${(e as Error).message}`)
      return { record: rec, proofRan, fatal: `Stopped: ${(e as Error).message}` }
    }
    rec.reasons.push(`Could not read the issue: ${e instanceof OlostepError ? e.message : String(e)}`)
    return { record: rec, proofRan, fatal: null }
  }
}

export interface MultiRun {
  startedAt: string
  finishedAt: string
  searches: Array<{ repo: string; query: string; listUrl: string; totalMatching: number | null; listed: number }>
  /** Every unique issue seen, with the screening outcome. Screened-out issues keep their reason. */
  screened: Array<{ issue: IssueListItem; fetched: boolean; reason: string | null }>
  examined: CompetitorOpportunity[]
  counts: { listed: number; screenedOut: number; examined: number; qualified: number; reviewOnly: number; rejected: number; proofsRun: number }
  notes: string[]
}

/** Several competitors at once: search -> screen -> examine. `extra` issues are examined even if screening would skip them (labelled). */
export async function runModeAMulti(o: { client: OlostepClient; searches: Array<{ repo: string; query: string }>; maxExamined: number; extra?: string[]; now?: () => Date }): Promise<MultiRun> {
  const now = o.now ?? (() => new Date())
  const startedAt = now().toISOString()
  const searches: MultiRun['searches'] = []
  const all = new Map<string, IssueListItem>()
  const notes: string[] = []
  for (const q of o.searches) {
    const listUrl = issueSearchUrl(q.repo, q.query)
    try {
      const list = await o.client.scrape({ url_to_scrape: listUrl, formats: ['markdown'], wait_before_scraping: 3000 }, { prospectId: 'modeA' })
      const { items, total } = parseIssueList(list.result.markdown_content ?? '', q.repo)
      searches.push({ ...q, listUrl, totalMatching: total, listed: items.length })
      for (const i of items) if (!all.has(i.url)) all.set(i.url, i)
    } catch (e) {
      if (isFatal(e)) throw e
      notes.push(`Search ${q.repo} "${q.query}" failed: ${(e as Error).message}`)
      searches.push({ ...q, listUrl, totalMatching: null, listed: 0 })
    }
  }
  const screened: MultiRun['screened'] = []
  const toExamine: Array<{ issue: IssueListItem; triage: string }> = []
  const extra = new Set(o.extra ?? [])
  for (const i of all.values()) {
    const s = screenIssue(i, now())
    const forced = extra.has(i.url)
    screened.push({ issue: i, fetched: s.fetch || forced, reason: s.fetch ? null : (s as { reason: string }).reason })
    if (s.fetch) toExamine.push({ issue: i, triage: 'rules' })
    else if (forced) toExamine.push({ issue: i, triage: `manual (rules said: ${(s as { reason: string }).reason})` })
  }
  const examined: CompetitorOpportunity[] = []
  let proofsRun = 0
  for (const { issue, triage } of toExamine.slice(0, o.maxExamined)) {
    const r = await examineIssue(o.client, issue, now, triage)
    examined.push(r.record)
    proofsRun += r.proofRan ? 1 : 0
    if (r.fatal) {
      notes.push(r.fatal)
      break
    }
  }
  if (toExamine.length > o.maxExamined) notes.push(`${toExamine.length - o.maxExamined} screened-in issues not examined (limit ${o.maxExamined}).`)
  const count = (d: ModeADecision) => examined.filter((x) => x.decision === d).length
  return {
    startedAt,
    finishedAt: now().toISOString(),
    searches,
    screened,
    examined,
    counts: { listed: all.size, screenedOut: screened.filter((x) => !x.fetched).length, examined: examined.length, qualified: count('QUALIFIED'), reviewOnly: count('REVIEW_ONLY'), rejected: count('REJECTED'), proofsRun },
    notes,
  }
}

function firstTestableUrl(body: string): string | null {
  return failureUrls(body)[0] ?? null
}

function preProfileRejections(rec: CompetitorOpportunity, now: Date): string[] {
  const r: string[] = []
  const page = rec.page!
  if (page.state === 'closed') r.push('The issue is closed.')
  if (page.linkedPullRequests.length) r.push(`A fix is already in progress (${page.linkedPullRequests.join(', ')}).`)
  const updated = rec.issue.updatedAt ? Date.parse(rec.issue.updatedAt) : NaN
  if (Number.isFinite(updated) && (now.getTime() - updated) / 86_400_000 > FRESH_DAYS) r.push(`No activity for more than ${FRESH_DAYS} days.`)
  if (rec.signal!.category === 'E_insufficient_evidence') r.push('The report does not describe a problem Olostep could address.')
  return r
}

/** Technical verification and commercial qualification stay separate; every reason is kept. */
export function qualify(rec: CompetitorOpportunity, now: Date): void {
  const reasons = [...preProfileRejections(rec, now)]
  const s = rec.signal!
  if (rec.page?.selfHosted) reasons.push('The author runs the self-hosted version. A fix from the maintainers, not a new provider, is the likely path.')
  const ruledOut = reasons.length > 0
  if (rec.profile && s.identityConfidence === 'none') reasons.push("The author's public profile names no company, so this is not a sales lead.")
  else if (!rec.profile) reasons.push(ruledOut || !s.technicallyTestable ? "Author's company not checked: the issue was already ruled out." : "Author's company not checked.")
  if (!s.technicallyTestable) reasons.push('No public page in the report that Olostep could re-test.')
  else if (!rec.test?.ourTest) reasons.push('Re-test not run: the issue was already ruled out.')
  else if (rec.test.outcome !== 'VERIFIED') reasons.push(`Olostep re-test was ${rec.test.outcome}: ${rec.test.observedResult ?? ''}`.trim())
  rec.reasons = reasons
  const hard = reasons.some((x) => /closed|fix is already|No activity|not a sales lead|does not describe|not checked/.test(x))
  rec.outreachAllowed = reasons.length === 0
  rec.decision = rec.outreachAllowed ? 'QUALIFIED' : hard ? 'REJECTED' : 'REVIEW_ONLY'
  rec.assessment = assessModeA(rec)
}

// ---------- Multi-competitor screening (Phase 2B) ----------

const SPAM_OR_LISTING = /\b(listed on|listing on|claim \/ update|badge|config generator|setup guide for|trust registry|security assessment|opentrustbench|monetization support|token metering|tool definitions over time|1-click)\b|@[a-z0-9.-]+\.[a-z]{2,}/i
const WEB_DATA_PROBLEM = /\b(extract\w*|scrap\w*|crawl\w*|fetch\w*|blocked|anti-?bot|cloudflare|empty (markdown|results?|content)|missing|pdf|office document|credits?|token usage|payment required|402|pric\w*|time(d)? ?out|never return|stale cache|malformed|javascript|spa\b|dynamic)\b/i

const SELF_HOSTED_TITLE = /\[self-host\]|self-?hosted|firecrawl-local|\bserve:|\bdocker\b|kubernetes|nuq-?worker|playwright-service|egress proxy|ALLOW_PRIVATE_IP/i
const FEATURE_OR_INTERNAL = /^\s*\[feat\]|\bfeature( request)?\b|^\s*(rfc|proposal)\b|\bconfig option\b|\bdump\(\)|load\(\)|\bsdk\b.*\b(timeout|silently|types?)\b|getCrawlStatus|tryFetchSitemapLinks|robots\.txt|liveness|readiness|inputSchema|outputSchema|authorization surfaces|tool descriptions?|py\.typed/i

export type ScreenOutcome = { fetch: true } | { fetch: false; reason: string }

/**
 * Cheap, deterministic triage from the issue list alone, before spending a credit on the issue page.
 * Never promotes anything: it only decides which issues are worth reading in full.
 */
export function screenIssue(i: IssueListItem, now: Date): ScreenOutcome {
  const title = i.title.trim()
  const updated = i.updatedAt ? Date.parse(i.updatedAt) : NaN
  if (Number.isFinite(updated) && (now.getTime() - updated) / 86_400_000 > FRESH_DAYS) return { fetch: false, reason: `No activity for more than ${FRESH_DAYS} days.` }
  if (title.replace(/\[[^\]]*\]/g, '').trim().length < 8 || SPAM_OR_LISTING.test(title)) return { fetch: false, reason: 'Spam, empty title or a directory/listing request, not a customer problem.' }
  if (SELF_HOSTED_TITLE.test(title)) return { fetch: false, reason: 'Self-hosted or local deployment issue: a maintainer fix, not a provider switch, is the likely path.' }
  if (FEATURE_OR_INTERNAL.test(title)) return { fetch: false, reason: 'Feature request, proposal or library-internal bug, not a reported failure to get data.' }
  if (!WEB_DATA_PROBLEM.test(title)) return { fetch: false, reason: 'Not about getting data from the web (SDK, docs, typing or tooling).' }
  return { fetch: true }
}

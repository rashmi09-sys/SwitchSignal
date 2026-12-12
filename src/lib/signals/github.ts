import { createHash } from 'node:crypto'
import type { ComplaintTest, Signal, SignalCategory } from '../../types/index.ts'
import { checkPublicUrl, isTestFixtureHost } from '../security/url.ts'

/** GitHub and the competitors' own sites: links to their docs or dashboards are references, not failing pages. */
export const COMPETITOR_HOSTS = /(^|\.)(github(usercontent)?\.com|firecrawl\.dev|crawl4ai\.com|tavily\.com|exa\.ai|jina\.ai|apify\.com|crawlee\.dev|olostep\.com)$/

/**
 * Mode A: competitor complaint signals from public GitHub issues.
 * STATUS: classification, testability and labelling are implemented and offline-tested.
 * Fetching issue pages through Olostep needs one live capture to write the page parser (Phase 2).
 */
export interface IssueInput {
  url: string
  title: string
  body: string
  state: 'open' | 'closed'
  createdAt: string | null
  updatedAt: string | null
  capturedAt: string
  /** Company link from the author's public profile, if any. Never guessed. */
  authorOrgEvidence?: { company: string; evidenceUrl: string } | null
}

const RULES: Array<{ category: SignalCategory; re: RegExp }> = [
  // Explicit intent only: a bare mention of "alternative" (e.g. "an alternative approach") is not intent to switch.
  { category: 'A_explicit_switching_intent', re: /\b(alternatives? to (firecrawl|tavily|exa|jina|crawl4ai|apify|this|it)\b|looking for (an |a )?(alternative|replacement)|switch(ed|ing)? (away from|from|off)\b|migrat(e|ed|ing) (away from|from|off)\b|replac(e|ed|ing) (firecrawl|tavily|exa|jina|crawl4ai|apify)\b|moving (away from|off)\b|cancel(led|ling)? (my|our) (subscription|plan))/i },
  { category: 'C_commercial_friction', re: /\b(pric(e|ing)|too expensive|cost(s|ly)?|credits? (ran out|burn|usage|exhausted|consumed)|max(imum)? credits|over-?consum\w*|billing|charged|quota|rate limit(ed)?|429)\b/i },
  { category: 'B_active_technical_pain', re: /\b(empty (result|markdown|content|response|cells?)|missing (content|data|text|table|cells?)|blocked|403|404|not found|captcha|cloudflare|timeout|timed out|hang(s|ing)?|stuck|fails? (to (scrape|crawl|extract)|consistently)|no (extraction )?output|wrong (output|data|column|headers?)|shift(s|ed)? left|dropped|broken|inconsistent|truncat(ed|es)|pdf (extraction|parsing|tables?))\b/i },
]

const PAIN_TESTABLE = /\b(scrape|crawl|extract|markdown|html|pdf|table|page|website|url)\b/i

const FAILURE_LINE = /(scrap|crawl|extract|fetch|request|curl|returned?|returns|fails?|failed|failing|empty|blocked|40[34]|timed? ?out|--urls?|["']url["']|\burl:)/i
const REFERENCE_LINE = /\b(see|audits?|blog|readme|changelog|learn more|for reference|handled the same)\b/i
/** Reader proxies wrap the real target: r.jina.ai/https://site/page -> https://site/page. */
function unwrapProxy(u: string): string {
  const m = /^https?:\/\/r\.jina\.ai\/(https?:\/\/.+)$/i.exec(u)
  return m ? m[1]! : u
}

/**
 * Public pages the report says failed, in order. A URL counts only on a line that describes a request or a
 * failure, never on a line that reads like a reference ("see the audits", docs links). Truncated URLs
 * ("https://site/...") and placeholder or competitor domains are skipped. Live findings, 2026-12-12.
 */
export function failureUrls(body: string): string[] {
  const out: string[] = []
  for (const line of body.split('\n')) {
    if (!FAILURE_LINE.test(line) || REFERENCE_LINE.test(line)) continue
    for (const raw of line.match(/https?:\/\/[^\s)>\]"'`\\]+/g) ?? []) {
      if (/\.\.\.?$|…$/.test(raw)) continue
      const u = unwrapProxy(raw.replace(/[.,;:]+$/, ''))
      const c = checkPublicUrl(u)
      if (!c.ok || isTestFixtureHost(c.url.hostname) || COMPETITOR_HOSTS.test(c.url.hostname)) continue
      if (!out.includes(c.url.toString())) out.push(c.url.toString())
    }
  }
  return out
}

/** Kept for callers that want every candidate; same rules as failureUrls. */
export function testableUrls(body: string): string[] {
  return failureUrls(body)
}

export function classifyIssue(issue: IssueInput, now = new Date()): Signal {
  const text = `${issue.title}\n${issue.body}`
  const matched = RULES.filter((r) => r.re.test(text))
  const category: SignalCategory = matched[0]?.category ?? (PAIN_TESTABLE.test(text) ? 'D_potential_fit' : 'E_insufficient_evidence')
  const urls = testableUrls(issue.body)
  // Testable when the report describes a technical or cost problem on a public page we can fetch ourselves.
  const describesFailure = RULES.some((r) => r.category === 'B_active_technical_pain' && r.re.test(text))
  const testable = (category === 'B_active_technical_pain' || category === 'C_commercial_friction' || describesFailure) && urls.length > 0
  const ageDays = issue.updatedAt ? (now.getTime() - Date.parse(issue.updatedAt)) / 86_400_000 : null
  const stillRelevant = issue.state === 'closed' ? false : ageDays === null ? null : ageDays <= 180
  const firstLine = issue.body.split('\n').map((l) => l.trim()).find((l) => l.length > 20) ?? issue.title
  const excerpt = firstLine.slice(0, 280)
  const assoc = issue.authorOrgEvidence ?? null
  return {
    id: 'sig_' + createHash('sha256').update(issue.url).digest('hex').slice(0, 12),
    sourceUrl: issue.url,
    sourceType: 'github_issue',
    publishedAt: issue.createdAt,
    capturedAt: issue.capturedAt,
    excerpt,
    reportedProblem: issue.title,
    category,
    companyAssociation: { company: assoc?.company ?? null, evidence: assoc?.evidenceUrl ?? null },
    identityConfidence: assoc ? 'probable' : 'none',
    technicallyTestable: testable,
    stillRelevant,
    observation: `A public issue titled "${issue.title}" was opened ${issue.createdAt ?? 'on an unknown date'} and is ${issue.state}.`,
    interpretation:
      category === 'A_explicit_switching_intent'
        ? 'The author may be evaluating other providers. This is an inference from their wording.'
        : category === 'B_active_technical_pain'
          ? 'The author reports a technical problem. A complaint is not evidence that they want to switch.'
          : category === 'C_commercial_friction'
            ? 'The author mentions cost or limits. This may or may not affect a buying decision.'
            : 'Not enough to act on.',
    action:
      issue.state === 'closed'
        ? 'Skip: the issue is closed.'
        : !assoc
          ? 'Do not contact. No public link between this author and a company.'
          : testable
            ? 'Run the equivalent public test with Olostep, then review before any outreach.'
            : 'Review manually. Nothing here can be re-tested automatically.',
  }
}

/** Builds the honest record of a re-test. A reported failure and an observed result are kept apart. */
export function complaintTest(signal: Signal, ours: { ran: string; observed: string; outcome: ComplaintTest['outcome'] } | null): ComplaintTest {
  return {
    signalId: signal.id,
    originallyReported: `${signal.reportedProblem} (reported at ${signal.sourceUrl}, ${signal.publishedAt ?? 'date unknown'})`,
    ourTest: ours?.ran ?? null,
    observedResult: ours?.observed ?? null,
    outcome: ours ? ours.outcome : signal.technicallyTestable ? 'INCONCLUSIVE' : 'UNSUPPORTED',
    limitations: [
      'We did not run the competitor. Their failure is as reported by the issue author, not reproduced by us.',
      'One successful run on one page does not show Olostep is better in general.',
      ...(signal.identityConfidence === 'none' ? ['The author is not linked to any company, so this is not a sales lead.'] : []),
    ],
  }
}

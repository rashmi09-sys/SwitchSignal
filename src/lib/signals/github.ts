import { createHash } from 'node:crypto'
import type { ComplaintTest, Signal, SignalCategory } from '../../types/index.ts'
import { checkPublicUrl } from '../security/url.ts'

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
  { category: 'A_explicit_switching_intent', re: /\b(alternative to|alternatives?\b|switch(ing)? (away|from|to)|migrat(e|ing) (away|from|off)|replac(e|ing) (it|firecrawl)|moving (away|off))/i },
  { category: 'C_commercial_friction', re: /\b(pric(e|ing)|too expensive|cost(s|ly)?|credits? (ran out|burn|usage|exhausted|consumed)|max(imum)? credits|over-?consum\w*|billing|charged|quota|rate limit(ed)?|429)\b/i },
  { category: 'B_active_technical_pain', re: /\b(empty (result|markdown|content|response|cells?)|missing (content|data|text|table|cells?)|blocked|403|404|not found|captcha|cloudflare|timeout|timed out|hang(s|ing)?|stuck|fails? (to (scrape|crawl|extract)|consistently)|no (extraction )?output|wrong (output|data|column|headers?)|shift(s|ed)? left|dropped|broken|inconsistent|truncat(ed|es)|pdf (extraction|parsing|tables?))\b/i },
]

const PAIN_TESTABLE = /\b(scrape|crawl|extract|markdown|html|pdf|table|page|website|url)\b/i

/** Public http(s) URLs mentioned in the issue that we could re-test. GitHub, localhost and private hosts excluded. */
export function testableUrls(body: string): string[] {
  const urls = (body.match(/https?:\/\/[^\s)>\]"'`]+/g) ?? []).map((u) => u.replace(/[.,;:]+$/, ''))
  return [...new Set(urls)].filter((u) => {
    const c = checkPublicUrl(u)
    return c.ok && !/(^|\.)github(usercontent)?\.com$|(^|\.)firecrawl\.dev$/.test(c.url.hostname)
  })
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

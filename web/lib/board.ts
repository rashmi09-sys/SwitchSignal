// Server-only. Turns research runs into the Switchboard: companies, the outcome each reached, the decision
// nodes they pass through, and plain-language explanations. Everything is derived from the engine's records;
// nothing here knows about any particular company.
import type { AgentAnswer } from '../../src/lib/agent/answer.ts'
import type { Opportunity } from '../../src/types/index.ts'
import type { OpportunityEntry } from './snapshot'
import { runById } from './data'

export type Outcome = 'ready' | 'waiting' | 'partial' | 'weak' | 'skipped' | 'failed'

/** Display order on the board: the most actionable first. */
export const OUTCOME_ORDER: Outcome[] = ['ready', 'waiting', 'partial', 'weak', 'skipped', 'failed']

export const OUTCOME_LABEL: Record<Outcome, string> = {
  ready: 'Ready',
  waiting: 'Needs input',
  partial: 'Partial',
  weak: 'Weak fit',
  skipped: 'Skipped',
  failed: 'Failed',
}

/** Path colour: green progressing, amber partial or missing evidence, grey stopped, red real failure. */
export const OUTCOME_TONE: Record<Outcome, 'green' | 'amber' | 'grey' | 'red'> = {
  ready: 'green',
  waiting: 'amber',
  partial: 'amber',
  weak: 'grey',
  skipped: 'grey',
  failed: 'red',
}

export interface JourneyStep {
  label: string
  tone: 'green' | 'amber' | 'grey' | 'red'
}

export interface Explanation {
  title: string
  happened: string
  why: string
  evidence: Array<{ text: string; href?: string }>
  needed: string
  links: Array<{ label: string; href: string }>
}

export interface BoardCompany {
  key: string
  runId: string
  runLabel: string
  domain: string
  name: string
  initial: string
  color: string
  outcome: Outcome
  stateLabel: string
  journey: JourneyStep[]
  explanation: Explanation
  assessments: { technical: { status: string; text: string }; relevance: { level: string; text: string }; intent: { level: string; text: string } }
  summary: string
  rows: number
  pages: number
  stale: number
  drafts: number
  proofToken: string | null
  illustrativeNotice: string | null
  demo: { answers: AgentAnswer[]; unsupported: AgentAnswer } | null
  email: { subject: string | null; body: string } | null
  capturedAt: string
}

export interface BoardNode {
  id: string
  outcome: Outcome
  stage: number
  title: string
  sub: string
  members: string[]
  explanation: Explanation
}

export interface Board {
  id: string
  label: string
  headline: string
  subline: string
  companies: BoardCompany[]
  nodes: BoardNode[]
  readyKey: string | null
}

const AVATAR = ['#6149d5', '#20594e', '#ec8641', '#202127', '#287ab7', '#a3416b', '#3f6c2a', '#7a5a12']
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
const word = (n: number) => WORDS[n] ?? n.toLocaleString('en-US')
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const MIN_ROWS = 3

export function outcomeOf(o: Opportunity): Outcome {
  if (o.state === 'ERROR') return 'failed'
  if (o.state === 'READY_FOR_REVIEW' || (o.state === 'VERIFIED' && o.outreach?.eligible)) return 'ready'
  if (o.state === 'RECIPE_SELECTED' || o.rejection?.reason === 'needs_customer_sample') return 'waiting'
  if (o.state === 'PARTIAL' || o.state === 'INSUFFICIENT_EVIDENCE') return 'partial'
  if (o.rejection?.reason === 'weak_business_relevance') return 'weak'
  return 'skipped'
}

function journeyOf(o: Opportunity, outcome: Outcome): JourneyStep[] {
  const a = o.assessment
  const rel = a?.businessRelevance
  const p = o.proof
  const steps: JourneyStep[] = [{ label: 'Company researched', tone: 'green' }]
  const fit = rel && rel.level !== 'none'
  if (rel?.segment === 'vertical_ai_agent' && rel.evidence[0]) steps.push({ label: `${cap(rel.evidence[0].replace(/^ai /i, 'AI '))} business`, tone: 'green' })
  if (rel?.servesVerticals[0] && rel.segment === 'vertical_ai_agent') steps.push({ label: `${cap(rel.servesVerticals[0])} use case`, tone: 'green' })
  else if (fit) steps.push({ label: rel!.level === 'strong' ? 'Strong use case' : 'Relevant use case', tone: 'green' })
  else steps.push({ label: 'No suitable supported use case', tone: 'grey' })
  if (outcome === 'skipped') {
    steps.push({ label: 'Skipped before proof', tone: 'grey' }, { label: 'Outreach blocked', tone: 'grey' })
    return steps
  }
  if (outcome === 'waiting') {
    steps.push({ label: 'Needs a customer website', tone: 'amber' }, { label: 'Waiting for input', tone: 'amber' })
    return steps
  }
  if (p?.illustrative) steps.push({ label: 'Customer website selected', tone: 'green' })
  if (outcome === 'failed') {
    steps.push({ label: 'Run failed', tone: 'red' })
    return steps
  }
  if (outcome === 'partial') {
    steps.push({ label: 'Insufficient content', tone: 'amber' }, { label: `${cap(word(p?.rows.length ?? 0).toLowerCase())} verified section${p?.rows.length === 1 ? '' : 's'}`, tone: 'amber' }, { label: 'Partial proof', tone: 'amber' }, { label: 'Outreach blocked', tone: 'grey' })
    return steps
  }
  steps.push({ label: 'Proof verified', tone: 'green' }, { label: `${p?.rows.length ?? 0} verified sections`, tone: 'green' })
  if (outcome === 'weak') {
    steps.push({ label: 'Weak business relevance', tone: 'grey' }, { label: 'Outreach blocked', tone: 'grey' })
    return steps
  }
  steps.push({ label: `${cap(word(o.outreach?.drafts.length ?? 0).toLowerCase())} outreach drafts`, tone: 'green' }, { label: 'Ready for human review', tone: 'green' })
  return steps
}

function explain(o: Opportunity, outcome: Outcome): Explanation {
  const name = o.prospect.name ?? o.prospect.domain
  const rel = o.assessment?.businessRelevance
  const p = o.proof
  const homepage = o.research?.evidence.slice(0, 3).map((e) => ({ text: `“${e}” · their homepage`, href: o.prospect.website })) ?? []
  const sources = p?.sources.map((s) => ({ text: s.url.replace(/^https?:\/\/(www\.)?/, ''), href: s.url })) ?? []
  const ws = { label: 'Open workspace', href: `/prospects/${o.prospect.domain}` }
  switch (outcome) {
    case 'ready':
      return {
        title: `Why did ${name} qualify?`,
        happened: `We built the sample that would matter to them and it held up: ${p!.rows.length} verified sections from ${p!.sources.length} public pages${p?.agentDemo ? `, and a test calling agent answered ${p.agentDemo.answers.filter((a) => a.answered).length} of ${p.agentDemo.answers.length} caller questions from them` : ''}.`,
        why: rel?.why ?? '',
        evidence: [...homepage, ...sources.slice(0, 3)],
        needed: 'A person reviews the proof page and the drafts. Nothing is sent automatically.',
        links: [ws, ...(o.proofPageToken ? [{ label: 'Preview proof page', href: `/preview/${o.proofPageToken}` }] : []), { label: 'Review outreach', href: `/outreach?prospect=${o.prospect.domain}` }],
      }
    case 'partial':
      return {
        title: `Why was ${name} stopped?`,
        happened: `We read ${p?.sources.length ?? 0} of their pages and only ${p?.rows.length ?? 0} section${p?.rows.length === 1 ? '' : 's'} passed verification.`,
        why: `A useful sample needs at least ${MIN_ROWS} verified sections. With fewer, the proof would be thin, so no draft was written.`,
        evidence: sources,
        needed: 'More readable pages (docs, FAQs or help articles), or a person choosing specific pages to capture.',
        links: [ws],
      }
    case 'waiting':
      return {
        title: `What does ${name} need?`,
        happened: 'We know which proof would matter to them, but it needs a public website from one of their customers.',
        why: rel?.why ?? '',
        evidence: homepage,
        needed: rel?.chosen?.needs ?? 'A sample customer website.',
        links: [ws],
      }
    case 'weak':
      return {
        title: `Why isn’t ${name} pitched?`,
        happened: `The extraction worked (${p?.rows.length ?? 0} verified records), but it was built from their own pages.`,
        why: 'A working sample they would not care about is not a reason to contact them.',
        evidence: sources,
        needed: 'A proof built from the kind of website their customers have.',
        links: [ws],
      }
    case 'failed':
      return { title: `What went wrong with ${name}?`, happened: o.rejection?.explanation ?? 'The run stopped with an error.', why: 'Failures are shown as they happened; captured results are never substituted.', evidence: [], needed: 'Check Activity and Credits before retrying.', links: [ws, { label: 'Activity', href: '/activity' }] }
    default:
      return {
        title: `Why was ${name} skipped?`,
        happened: 'We read their homepage and found nothing that one of our proof recipes could help with.',
        why: 'SwitchSignal stopped before spending credits on a proof nobody would care about.',
        evidence: homepage.length ? homepage : [{ text: o.prospect.website, href: o.prospect.website }],
        needed: 'A use case we support: website knowledge for agents or search, job listings for recruiting, or pricing for e-commerce.',
        links: [ws],
      }
  }
}

function companyOf(e: OpportunityEntry, index: number): BoardCompany {
  const o = e.opportunity
  const outcome = outcomeOf(o)
  const a = o.assessment
  const p = o.proof
  const draft = o.outreach?.eligible ? o.outreach.drafts.find((d) => d.channel === 'cold_email') : undefined
  const pages = p?.sources.length ?? 0
  const relText: Record<string, string> = {
    strong: a?.businessRelevance.segment === 'vertical_ai_agent' && a.businessRelevance.servesVerticals[0] ? `${o.prospect.name} could use this when preparing its agents for ${a.businessRelevance.servesVerticals[0]} businesses.` : 'This is close to what their product needs.',
    moderate: 'Relevant to what they build, but without a known customer use.',
    weak: 'It works, but they would not pay for it.',
    none: 'Nothing on their site matches a use case we support.',
  }
  const tech = a?.technicalProof.status ?? 'NOT_RUN'
  return {
    key: e.key,
    runId: e.runId,
    runLabel: runById(e.runId)?.label ?? e.runId,
    domain: o.prospect.domain,
    name: o.prospect.name ?? o.prospect.domain,
    initial: (o.prospect.name ?? o.prospect.domain).charAt(0).toUpperCase(),
    color: AVATAR[index % AVATAR.length]!,
    outcome,
    stateLabel: OUTCOME_LABEL[outcome],
    journey: journeyOf(o, outcome),
    explanation: explain(o, outcome),
    assessments: {
      technical: { status: tech, text: tech === 'VERIFIED' ? `The agent extracted ${p!.rows.length} usable knowledge sections from ${pages} public pages.` : tech === 'PARTIAL' ? `Only ${p?.rows.length ?? 0} section passed verification; a sample needs ${MIN_ROWS}.` : 'No proof was run, so nothing was spent on one.' },
      relevance: { level: a?.businessRelevance.level ?? 'none', text: relText[a?.businessRelevance.level ?? 'none']! },
      intent: { level: a?.buyingIntent.level ?? 'none', text: a?.buyingIntent.level === 'none' || !a ? `We found no public evidence that ${o.prospect.name} is looking to buy or switch.` : a.buyingIntent.note },
    },
    summary: o.rejection?.explanation ?? p?.summary ?? '',
    rows: p?.rows.length ?? 0,
    pages,
    stale: p?.droppedRows.filter((d) => d.check === 'stale').length ?? 0,
    drafts: o.outreach?.eligible ? o.outreach.drafts.length : 0,
    proofToken: o.proofPageToken,
    illustrativeNotice: p?.illustrative?.notice ?? null,
    demo: p?.agentDemo ? { answers: p.agentDemo.answers, unsupported: p.agentDemo.unsupported } : null,
    email: draft ? { subject: draft.subject, body: draft.body } : null,
    capturedAt: runById(e.runId)?.capturedAt ?? '',
  }
}

function nodesFor(companies: BoardCompany[], entries: Map<string, Opportunity>): BoardNode[] {
  const nodes: BoardNode[] = []
  const by = (o: Outcome) => companies.filter((c) => c.outcome === o)
  const ready = by('ready')
  if (ready.length) {
    const one = ready.length === 1 ? ready[0]! : null
    const o = one ? entries.get(one.key)! : null
    const rel = o?.assessment?.businessRelevance
    const fitSub = one && rel?.segment === 'vertical_ai_agent' && rel.servesVerticals[0] ? `${cap(rel.servesVerticals[0])} calls` : `${ready.length} strong fits`
    const ex = one ? one.explanation : { title: 'Why did these qualify?', happened: `${ready.length} proofs verified and relevant.`, why: '', evidence: [], needed: 'Human review.', links: [] }
    const members = ready.map((c) => c.key)
    nodes.push({ id: 'ready-fit', outcome: 'ready', stage: 1, title: one ? `Fits ${one.name.split(' ')[0]}` : 'Strong fit', sub: fitSub, members, explanation: { ...ex, title: one ? `Why does this fit ${one.name}?` : 'Why do these fit?', happened: rel?.why ?? ex.happened } })
    nodes.push({ id: 'ready-proof', outcome: 'ready', stage: 2, title: 'Proof verified', sub: one ? `${one.rows} sections` : `${ready.length} proofs`, members, explanation: { ...ex, title: 'What did we verify?', happened: one ? `${one.rows} sections from ${one.pages} public pages, each checked word for word against its source. ${one.stale ? `${one.stale} outdated sections were removed.` : ''}`.trim() : ex.happened } })
    const drafts = ready.reduce((n, c) => n + c.drafts, 0)
    nodes.push({ id: 'ready-review', outcome: 'ready', stage: 3, title: 'Review email', sub: `${drafts} drafts ready`, members, explanation: { ...ex, title: 'What happens next?', happened: `${drafts} drafts written only from verified facts. They are unsent.`, needed: 'A person reviews, edits and revalidates. SwitchSignal never sends anything.' } })
  }
  const partial = by('partial')
  if (partial.length) {
    const counts = [...new Set(partial.map((c) => c.rows))]
    const first = partial[0]!.explanation
    nodes.push({
      id: 'partial',
      outcome: 'partial',
      stage: 2,
      title: 'Needs more data',
      sub: counts.length === 1 ? `${counts[0]} of ${MIN_ROWS} sections${partial.length > 1 ? ' each' : ''}` : `Under ${MIN_ROWS} sections`,
      members: partial.map((c) => c.key),
      explanation: { ...first, title: partial.length > 1 ? `Why were ${partial.map((c) => c.name).join(' and ')} stopped?` : first.title, happened: partial.map((c) => `${c.name}: ${c.rows} of ${MIN_ROWS} sections verified from ${c.pages} pages.`).join(' '), evidence: partial.flatMap((c) => c.explanation.evidence) },
    })
  }
  const waiting = by('waiting')
  if (waiting.length) nodes.push({ id: 'waiting', outcome: 'waiting', stage: 1, title: 'Needs input', sub: 'Customer site needed', members: waiting.map((c) => c.key), explanation: waiting[0]!.explanation })
  const weak = by('weak')
  if (weak.length) nodes.push({ id: 'weak', outcome: 'weak', stage: 2, title: 'Weak fit', sub: 'Works, not pitched', members: weak.map((c) => c.key), explanation: weak[0]!.explanation })
  const skipped = by('skipped')
  if (skipped.length)
    nodes.push({
      id: 'skipped',
      outcome: 'skipped',
      stage: 1,
      title: 'No match',
      sub: 'No proof attempted',
      members: skipped.map((c) => c.key),
      explanation: { ...skipped[0]!.explanation, title: skipped.length > 1 ? `Why were ${skipped.map((c) => c.name).join(' and ')} skipped?` : skipped[0]!.explanation.title, evidence: skipped.flatMap((c) => c.explanation.evidence.map((x) => ({ ...x, text: `${c.name}: ${x.text}` }))) },
    })
  const failed = by('failed')
  if (failed.length) nodes.push({ id: 'failed', outcome: 'failed', stage: 2, title: 'Run failed', sub: `${failed.length} run${failed.length === 1 ? '' : 's'}`, members: failed.map((c) => c.key), explanation: failed[0]!.explanation })
  return nodes
}

/** One board per view: latest result per company, or one recorded run. */
export function buildBoard(id: string, label: string, entries: OpportunityEntry[], colorsFrom?: Board): Board {
  const companies = entries.map((e, i) => companyOf(e, i)).sort((a, b) => OUTCOME_ORDER.indexOf(a.outcome) - OUTCOME_ORDER.indexOf(b.outcome))
  // Colours follow the board order (most actionable first), and stay the same for a company across views.
  companies.forEach((c, i) => {
    c.color = colorsFrom?.companies.find((x) => x.domain === c.domain)?.color ?? AVATAR[i % AVATAR.length]!
  })
  const map = new Map(entries.map((e) => [e.key, e.opportunity]))
  const ready = companies.filter((c) => c.outcome === 'ready')
  const n = companies.length
  const headline = n === 0 ? 'No research yet.' : `${word(n)} prospect${n === 1 ? '' : 's'}. ${ready.length ? `${word(ready.length)} ready for review.` : 'None ready for review yet.'}`
  return {
    id,
    label,
    headline,
    subline: n ? 'Follow each company to see why it moved forward or stopped.' : 'Start new research to see companies move through the board.',
    companies,
    nodes: nodesFor(companies, map),
    readyKey: ready[0]?.key ?? null,
  }
}

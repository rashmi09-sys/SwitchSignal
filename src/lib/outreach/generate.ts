import { z } from 'zod'
import type { CheckResult, JobRow, KnowledgeRow, Opportunity, OutreachDraft, OutreachPackage, OutreachVariation, PriceRow } from '../../types/index.ts'
import { outreachAllowed } from '../qualification/qualify.ts'
import { RECIPES } from '../recipes/index.ts'
import { untrusted, type LLM } from '../llm/provider.ts'

export const PROOF_LINK = '{{PROOF_URL}}'

/**
 * Outreach is assembled only from a library of sentences. Each sentence is either a fact filled from the
 * verified proof, a question, or a courtesy line that asserts nothing about the prospect. Templates and LLM
 * drafts both choose sentence ids from this library, and the validator rejects any text outside it, so a
 * draft cannot state something the proof does not support ("your team already approved the migration").
 */
export type SentenceKind = 'fact' | 'question' | 'courtesy' | 'link'

export interface Sentence {
  id: string
  kind: SentenceKind
  text: string
  /** For facts: what in the proof supports it. */
  evidence: string | null
}

interface Facts {
  company: string
  recipeLabel: string
  sampleWork: string
  rows: number
  /** Rows extracted but left out by verification. */
  dropped: number
  example: string
  exampleEvidence: string
  /** Present for illustrative customer-site samples. */
  customerSite?: { business: string; vertical: string; pages: number; question: string; answerSource: string; declined: string | null; agentPhrase: string; answered: number }
}

const BANNED = [
  /hope (this|you)[^.]*(finds|well)/i,
  /came across your (amazing|awesome|impressive)/i,
  /revolutioni[sz]e/i,
  /game[- ]?chang/i,
  /\bsynerg/i,
  /\bROI\b/,
  /\bguarantee/i,
  /\bbest[- ]in[- ]class\b/i,
  /\bworld[- ]class\b/i,
]

export function factsFor(o: Opportunity): Facts {
  const proof = o.proof!
  const recipe = RECIPES[proof.recipe]
  const company = o.prospect.name ?? o.research?.title?.split(/[|–—-]/)[0]?.trim() ?? o.prospect.domain
  let example: string
  let exampleEvidence: string
  if (proof.recipe === 'jobs') {
    const r = proof.rows[0] as JobRow
    example = `"${r.title}" in ${r.location}`
    exampleEvidence = r.jobUrl
  } else if (proof.recipe === 'pricing') {
    const r = proof.rows[0] as PriceRow
    example = `${r.product} at ${r.displayedPrice}`
    exampleEvidence = r.sourceUrl
  } else {
    const r = proof.rows[0] as KnowledgeRow
    example = `"${r.title}"`
    exampleEvidence = r.sourceUrl
  }
  const base: Facts = { company, recipeLabel: recipe.label, sampleWork: recipe.sampleWork, rows: proof.rows.length, dropped: proof.droppedRows.length, example, exampleEvidence }
  const ill = proof.illustrative
  const demo = proof.agentDemo
  const first = demo?.answers.find((a) => a.answered)
  if (ill && demo?.passed && first) {
    const agentPhrase = o.assessment?.businessRelevance.evidence[0] ?? 'AI agent'
    base.customerSite = {
      business: ill.business,
      vertical: ill.vertical,
      pages: new Set(proof.sources.map((x) => x.url)).size,
      question: first.question,
      answerSource: first.citations[0]!.sourceUrl,
      declined: demo.unsupported.answered ? null : demo.unsupported.question,
      agentPhrase,
      answered: demo.answers.filter((a) => a.answered).length,
    }
  }
  return base
}

/** The complete set of sentences any draft for this opportunity may use. */
export function sentenceLibrary(f: Facts): Sentence[] {
  const rowsEv = `proof has ${f.rows} verified rows`
  const label = f.recipeLabel.toLowerCase()
  return [
    { id: 'greet', kind: 'courtesy', text: 'Hi,', evidence: null },
    { id: 'thanks_connect', kind: 'courtesy', text: 'Thanks for connecting.', evidence: null },
    { id: 'built_sample', kind: 'fact', text: `I put together ${f.sampleWork} so you can see the output before we talk.`, evidence: 'proof page and verified rows' },
    { id: 'built_small', kind: 'fact', text: `I built a small ${label} sample for ${f.company} with Olostep: ${f.rows} source-linked records, including ${f.example}.`, evidence: `${rowsEv}; example from ${f.exampleEvidence}` },
    { id: 'rows_example', kind: 'fact', text: `It has ${f.rows} records, including ${f.example}, each linked to the page it came from.`, evidence: `${rowsEv}; example from ${f.exampleEvidence}` },
    { id: 'includes_example', kind: 'fact', text: `It includes ${f.example}.`, evidence: f.exampleEvidence },
    { id: 'link_full', kind: 'link', text: `The data, sources and the exact Olostep requests to reproduce it are here: ${PROOF_LINK}`, evidence: 'proof page' },
    { id: 'link_sample', kind: 'link', text: `Here is the sample I mentioned: ${PROOF_LINK}`, evidence: 'proof page' },
    { id: 'link_followup', kind: 'link', text: `Hi, a quick follow-up on the sample: ${PROOF_LINK}`, evidence: 'proof page' },
    { id: 'download', kind: 'fact', text: 'You can download it as JSON or CSV and rerun it with your own key.', evidence: 'proof page exports and reproducible code' },
    { id: 'q_refresh', kind: 'question', text: 'Would it be useful if this refreshed on a schedule for the sources you care about?', evidence: null },
    { id: 'q_fit', kind: 'question', text: 'Is this the kind of data your team works with?', evidence: null },
    { id: 'q_owner', kind: 'question', text: 'Who on your team would be the right person to look at this?', evidence: null },
    { id: 'offer_share', kind: 'courtesy', text: 'Happy to share it if useful.', evidence: null },
    { id: 'opt_out', kind: 'courtesy', text: 'If it is not relevant, a one-word reply is fine and I will not follow up again.', evidence: null },
    ...customerSiteSentences(f),
    ...founderSentences(f),
  ]
}

/** Sentences for illustrative customer-site samples. Each states only what the proof and the demo show. */
function customerSiteSentences(f: Facts): Sentence[] {
  const c = f.customerSite
  if (!c) return []
  return [
    { id: 'cs_why', kind: 'fact', text: `Your site describes an ${c.agentPhrase} for ${c.vertical} businesses, so I tested one of their websites, not your docs.`, evidence: `prospect homepage: "${c.agentPhrase}"; verticals named on the same page` },
    { id: 'cs_example', kind: 'fact', text: `I picked ${c.business} only as an example; they have not been contacted, and this implies nothing about their use of your product or ours.`, evidence: 'illustrative sample record' },
    { id: 'cs_rows', kind: 'fact', text: `Olostep captured ${c.pages} of its pages; ${f.rows} sections verified as cited knowledge (services, programs, process, areas, offices).`, evidence: `${c.pages} pages captured; proof has ${f.rows} verified sections` },
    { id: 'cs_answer', kind: 'fact', text: `Asked "${c.question}", my test agent, using only this data, answers with a quote and its source page.`, evidence: `agent demo answer cited to ${c.answerSource}` },
    ...(c.declined ? [{ id: 'cs_decline', kind: 'fact' as const, text: `Asked "${c.declined}", which the site never states, it declines instead of guessing.`, evidence: 'agent demo: unsupported question declined' }] : []),
    { id: 'cs_short', kind: 'fact', text: `I built a sample for ${f.company}: a ${c.vertical} website turned into ${f.rows} cited knowledge sections a calling agent can answer from.`, evidence: `proof has ${f.rows} verified sections; illustrative business ${c.business}` },
    { id: 'q_onboarding', kind: 'question', text: "Is getting each new customer's website into your agent part of onboarding today?", evidence: null },
  ]
}

export function subjectLibrary(f: Facts): string[] {
  const founder = founderSubjects(f).map((x) => x.text)
  if (f.customerSite) return [`Sample: agent knowledge from a ${f.customerSite.vertical} website`, `Re: Sample: agent knowledge from a ${f.customerSite.vertical} website`, ...founder]
  const label = f.recipeLabel.toLowerCase()
  return [`Sample: ${label} for ${f.company}`, `Re: Sample: ${label} for ${f.company}`, ...founder]
}

type Channel = OutreachDraft['channel']

/** Default compositions: sentence ids per channel, paragraphs separated by '|'. */
const PLANS: Record<Channel, { subject: number | null; ids: string[] }> = {
  cold_email: { subject: 0, ids: ['greet', '|', 'built_sample', 'rows_example', '|', 'link_full', '|', 'q_refresh'] },
  linkedin_connect: { subject: null, ids: ['built_small', 'offer_share'] },
  linkedin_followup: { subject: null, ids: ['thanks_connect', 'link_sample', '|', 'includes_example', 'download', 'q_fit'] },
  second_touch_email: { subject: 1, ids: ['link_followup', '|', 'opt_out'] },
}

const CUSTOMER_SITE_PLANS: Record<Channel, { subject: number | null; ids: string[] }> = {
  cold_email: { subject: 0, ids: ['greet', '|', 'cs_why', 'cs_example', '|', 'cs_rows', 'cs_answer', 'cs_decline', '|', 'link_full', '|', 'q_onboarding'] },
  linkedin_connect: { subject: null, ids: ['cs_short', 'offer_share'] },
  linkedin_followup: { subject: null, ids: ['thanks_connect', 'link_sample', '|', 'cs_example', 'cs_decline', 'q_onboarding'] },
  second_touch_email: { subject: 1, ids: ['link_followup', '|', 'opt_out'] },
}

export function plansFor(f: Facts): Record<Channel, { subject: number | null; ids: string[] }> {
  if (!f.customerSite) return PLANS
  // Without a declined question in the demo, the decline sentence does not exist, so plans skip it.
  const drop = (ids: string[]) => (f.customerSite!.declined ? ids : ids.filter((i) => i !== 'cs_decline'))
  return Object.fromEntries(Object.entries(CUSTOMER_SITE_PLANS).map(([k, v]) => [k, { ...v, ids: drop(v.ids) }])) as typeof PLANS
}

const LIMITS: Record<Channel, number> = { cold_email: 130, second_touch_email: 70, linkedin_connect: 55, linkedin_followup: 80 }

function assemble(lib: Sentence[], ids: string[]): { body: string; used: Sentence[] } {
  const byId = new Map(lib.map((s) => [s.id, s]))
  const paras: string[][] = [[]]
  const used: Sentence[] = []
  for (const id of ids) {
    if (id === '|') {
      paras.push([])
      continue
    }
    const s = byId.get(id)
    if (!s) throw new Error(`Unknown sentence id ${id}`)
    paras.at(-1)!.push(s.text)
    used.push(s)
  }
  return { body: paras.filter((p) => p.length).map((p) => p.join(' ')).join('\n\n'), used }
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

/**
 * Claim-level grounding: the body must be fully covered by library sentences, in any order,
 * with nothing left over. Returns the uncovered text, if any.
 */
export function uncoveredText(body: string, lib: Sentence[]): string {
  let rest = norm(body)
  const texts = lib.map((s) => norm(s.text)).sort((a, b) => b.length - a.length)
  while (rest) {
    const hit = texts.find((t) => rest.startsWith(t))
    if (!hit) return rest
    rest = rest.slice(hit.length).trim()
  }
  return ''
}

export function validateDraft(d: Pick<OutreachDraft, 'channel' | 'body' | 'subject'>, f: Facts): CheckResult[] {
  const lib = sentenceLibrary(f)
  const leftover = uncoveredText(d.body, lib)
  const subjectOk = d.subject === null || subjectLibrary(f).includes(d.subject)
  const text = `${d.subject ?? ''}\n${d.body}`
  const banned = BANNED.filter((re) => re.test(text)).map((re) => re.source)
  const words = d.body.split(/\s+/).filter(Boolean).length
  const covered = leftover ? [] : lib.filter((s) => norm(d.body).includes(norm(s.text)))
  const groundedFact = covered.some((s) => s.kind === 'fact' || s.kind === 'link')
  return [
    { id: 'claim_grounding', passed: leftover === '', detail: leftover ? `Unsupported text: "${leftover.slice(0, 120)}"` : 'Every sentence comes from the verified-fact library' },
    { id: 'subject_grounding', passed: subjectOk, detail: subjectOk ? 'Subject from the approved set' : `Unsupported subject: "${d.subject}"` },
    { id: 'no_hype', passed: banned.length === 0, detail: banned.length ? `Banned phrasing: ${banned.join(' | ')}` : 'No banned phrasing' },
    { id: 'references_sample', passed: groundedFact, detail: 'Cites at least one verified fact or the proof page' },
    { id: 'length', passed: words <= LIMITS[d.channel], detail: `${words} words (limit ${LIMITS[d.channel]})` },
  ]
}

function draftFrom(channel: Channel, subjectIdx: number | null, ids: string[], f: Facts, method: OutreachDraft['method']): OutreachDraft {
  const lib = sentenceLibrary(f)
  const { body, used } = assemble(lib, ids)
  const subject = subjectIdx === null ? null : (subjectLibrary(f)[subjectIdx] ?? null)
  return {
    channel,
    subject,
    body,
    claims: used.filter((s) => s.evidence).map((s) => ({ text: s.text, evidence: s.evidence! })),
    method,
    validation: validateDraft({ channel, subject, body }, f),
  }
}

const llmPlan = z.object({
  drafts: z
    .array(
      z.object({
        channel: z.enum(['cold_email', 'linkedin_connect', 'linkedin_followup', 'second_touch_email']),
        subject: z.number().int().min(0).max(1).nullable(),
        sentences: z.array(z.string()).min(1).max(10),
      }),
    )
    .length(4),
})

/**
 * Drafts only when the proof gate passes. Never sends anything.
 * With an LLM, the model only chooses and orders sentence ids; it never writes free text.
 */
export async function generateOutreach(o: Opportunity, llm: LLM | null = null): Promise<OutreachPackage> {
  const gate = outreachAllowed(o)
  if (!gate.allowed) return { eligible: false, reason: gate.reason, drafts: [], requiresHumanApproval: true }
  const f = factsFor(o)
  const plans = plansFor(f)
  const base = (Object.keys(plans) as Channel[]).map((c) => draftFrom(c, plans[c].subject, plans[c].ids, f, 'template'))
  const founder = founderVariations(o)
  if (!llm) return { eligible: true, reason: gate.reason, drafts: base, ...founder, requiresHumanApproval: true }
  const lib = sentenceLibrary(f)
  const out = await llm.json({
    system:
      'Compose four outreach drafts (cold_email, linkedin_connect, linkedin_followup, second_touch_email) by choosing sentence ids from the library, in order. ' +
      'Use "|" for a paragraph break. You cannot write new text. Pick subject 0 for first emails, 1 for follow-ups, null for LinkedIn. ' +
      'Return {"drafts":[{"channel","subject","sentences":[ids]}]}.',
    user: `LIBRARY (trusted):\n${lib.map((s) => `${s.id}: ${s.text}`).join('\n')}\n` + untrusted('COMPANY DESCRIPTION', o.research?.description ?? '', 600),
    schema: llmPlan,
  })
  if (!out) return { eligible: true, reason: gate.reason + ' (LLM unavailable or invalid; template drafts used.)', drafts: base, ...founder, requiresHumanApproval: true }
  const drafts = base.map((b) => {
    const p = out.drafts.find((d) => d.channel === b.channel)
    if (!p) return b
    try {
      const d = draftFrom(b.channel, p.subject, p.sentences, f, 'llm')
      return d.validation.every((c) => c.passed) ? d : b
    } catch {
      return b
    }
  })
  return { eligible: true, reason: gate.reason, drafts, ...founder, requiresHumanApproval: true }
}

// ---------- Founder-style outreach ----------
// Same rule as above: every sentence is a library entry tied to the proof, or a question / hedged line that
// asserts nothing new. The style is Rashmi's: lead with the work, short lines, one specific question.

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const word = (n: number) => WORDS[n] ?? String(n)
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const NOUN: Record<string, string> = { 'Structured website knowledge': 'sections', 'Job listing extraction': 'listings', 'Product pricing intelligence': 'products' }

/** Openers and closers the brief rules out; also checked on every founder draft. */
export const FOUNDER_BANNED: RegExp[] = [
  /hope you('| a)re doing well/i, /hope this finds you/i, /came across your/i, /browsing your website/i, /^\s*i'?m curious/im,
  /quick (question|one)/i, /i'?d love to/i, /i would love to/i, /just (wanted to reach out|checking in)/i, /following up on my previous/i,
  /amazing work/i, /wanted to introduce myself/i, /exploring synergies/i, /interested in learning more/i,
  /\bthoughts\?/i, /\binterested\?/i, /can we connect/i, /15 minutes/i, /love to hear your thoughts/i, /sounds interesting/i, /schedule a quick call/i, /\u2014/,
]

function founderSentences(f: Facts): Sentence[] {
  const c = f.customerSite
  const link = (id: string, text: string): Sentence => ({ id, kind: 'link', text, evidence: 'proof page' })
  if (c) {
    const total = c.answered + (c.declined ? 1 : 0)
    return [
      { id: 'f_gave', kind: 'fact', text: `I gave a test agent ${word(c.pages)} pages from a public ${c.vertical} website.`, evidence: `${c.pages} source pages captured` },
      { id: 'f_answered', kind: 'fact', text: `It answered ${word(c.answered)} caller questions with sources.`, evidence: `${c.answered} demo answers, each cited` },
      ...(c.declined
        ? [
            { id: 'f_last', kind: 'fact' as const, text: `The last one asked: "${c.declined}"`, evidence: 'agent demo: unsupported question' },
            { id: 'f_refused', kind: 'fact' as const, text: 'It refused to guess.', evidence: 'agent demo: unsupported question declined' },
            { id: 'f_counts', kind: 'fact' as const, text: `${cap(word(c.answered))} answers came back with sources. One was deliberately declined.`, evidence: `${c.answered} cited answers; 1 declined` },
          ]
        : []),
      { id: 'f_onboarding', kind: 'fact', text: `I built a small onboarding example for ${f.company} using a public ${c.vertical} website.`, evidence: `illustrative sample on ${c.business}` },
      { id: 'f_became', kind: 'fact', text: `${cap(word(c.pages))} pages became ${f.rows} verified knowledge sections.`, evidence: `${c.pages} pages; proof has ${f.rows} verified sections` },
      { id: 'f_dropped', kind: 'fact', text: `${cap(word(f.dropped))} other sections were left out during verification.`, evidence: `${f.dropped} rows rejected by verification` },
      { id: 'f_wanted', kind: 'fact', text: `I wanted to see how much an ${c.agentPhrase} could learn from ${word(c.pages)} public website pages.`, evidence: `prospect homepage: "${c.agentPhrase}"` },
      link('f_put', `The ${f.rows} verified sections and the working example are here: ${PROOF_LINK}`),
      link('f_here', `Here is the working sample: ${PROOF_LINK}`),
      link('f_built_here', `I built the example here: ${PROOF_LINK}`),
      link('f_same_page', `The dataset and the declined question are on the same page: ${PROOF_LINK}`),
      { id: 'f_best', kind: 'courtesy', text: "Best case, it gives you a faster way to prepare a new customer's agent.", evidence: null },
      { id: 'f_worst', kind: 'courtesy', text: 'Worst case, you keep the dataset.', evidence: null },
      { id: 'f_disclose', kind: 'fact', text: `The ${c.vertical} business is an independent example. I have not contacted them or tested your product.`, evidence: 'illustrative sample record' },
      { id: 'f_offer', kind: 'courtesy', text: "Give me a website you choose and 7 minutes. I'll show you what the agent can and can't answer.", evidence: null },
      { id: 'q_human', kind: 'question', text: `When a ${c.vertical} business joins ${f.company}, who decides which questions should still go to a human?`, evidence: null },
      { id: 'q_next_site', kind: 'question', text: `Which ${c.vertical} website should I try next?`, evidence: null },
      { id: 'q_hand_off', kind: 'question', text: `Which of these ${word(total)} questions would you still hand to a human?`, evidence: null },
      { id: 'q_before_after', kind: 'question', text: 'Would this be more useful before a demo or after a customer signs up?', evidence: null },
      { id: 'f_connect', kind: 'fact', text: `Built a small ${c.vertical} sample for ${f.company}: ${word(c.pages)} public pages, ${f.rows} verified sections${c.declined ? ', one question deliberately declined' : ''}.`, evidence: `${c.pages} pages; ${f.rows} sections` },
      { id: 'f_last_note', kind: 'courtesy', text: 'Last note from me on this.', evidence: null },
      ...meetingSentences(),
    ]
  }
  const noun = NOUN[f.recipeLabel] ?? 'records'
  return [
    { id: 'f_built', kind: 'fact', text: `I built a small sample for ${f.company} with Olostep: ${f.rows} ${noun}, each linked to its public source.`, evidence: `proof has ${f.rows} verified rows` },
    { id: 'f_example', kind: 'fact', text: `One of them is ${f.example}.`, evidence: f.exampleEvidence },
    { id: 'f_dropped', kind: 'fact', text: `${cap(word(f.dropped))} other rows were left out during verification.`, evidence: `${f.dropped} rows rejected by verification` },
    link('f_here', `Here is the working sample: ${PROOF_LINK}`),
    { id: 'f_best', kind: 'courtesy', text: 'Best case, it saves your team a manual pass.', evidence: null },
    { id: 'f_worst', kind: 'courtesy', text: 'Worst case, you keep the dataset.', evidence: null },
    { id: 'q_verify_first', kind: 'question', text: `If I repeated this for ten more sources, what would you want me to verify first?`, evidence: null },
    { id: 'q_collect_check', kind: 'question', text: 'Which takes longer today, collecting this data or checking that it is right?', evidence: null },
    { id: 'f_connect', kind: 'fact', text: `Built a small sample for ${f.company}: ${f.rows} ${noun} from public sources, each with its link.`, evidence: `proof has ${f.rows} verified rows` },
    { id: 'f_last_note', kind: 'courtesy', text: 'Last note from me on this.', evidence: null },
    ...meetingSentences(),
  ]
}

/** Next Tuesday at 11:10 AM ET, always in the future. A suggestion only: availability is never checked. */
export function proposedMeeting(now = new Date()): { label: string; iso: string } {
  const d = new Date(now)
  d.setUTCDate(d.getUTCDate() + (((2 - d.getUTCDay() + 7) % 7) || 7))
  const y = d.getUTCFullYear(), m = d.getUTCMonth(), day = d.getUTCDate()
  // 11:10 ET: UTC-5 in winter, UTC-4 in summer (approximate DST window, Mar to early Nov).
  const offset = m > 2 && m < 10 ? 4 : 5
  const iso = new Date(Date.UTC(y, m, day, 11 + offset, 10)).toISOString()
  const label = `Tuesday ${new Date(Date.UTC(y, m, day)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} at 11:10 AM ET`
  return { label, iso }
}

function meetingSentences(): Sentence[] {
  return [{ id: 'q_meeting', kind: 'question', text: `Would ${proposedMeeting().label} work?`, evidence: null }]
}

export function founderSubjects(f: Facts): Array<{ angle: 'result' | 'observation' | 'business'; text: string }> {
  const c = f.customerSite
  if (c) {
    return [
      { angle: 'result', text: `${cap(word(c.pages))} pages. ${f.rows} usable sections.` },
      { angle: 'observation', text: c.declined ? "The question I wouldn't let the agent answer" : `${cap(word(c.answered))} answers, each with its source` },
      { angle: 'business', text: `Before ${f.company}'s next ${c.vertical} customer goes live` },
    ]
  }
  const noun = NOUN[f.recipeLabel] ?? 'records'
  return [
    { angle: 'result', text: `${f.rows} ${noun}, every one with its source` },
    { angle: 'observation', text: `${cap(word(f.dropped))} rows I threw out on purpose` },
    { angle: 'business', text: `A sample built for ${f.company}` },
  ]
}

type Plan = { style: OutreachVariation['style']; label: string; channel: OutreachVariation['channel']; subject: number | null; ids: string[] }

function founderPlans(f: Facts): Plan[] {
  if (f.customerSite) {
    const d = !!f.customerSite.declined
    return [
      { style: 'proof_first', label: 'Proof-first', channel: 'cold_email', subject: d ? 1 : 0, ids: ['f_gave', '|', 'f_answered', ...(d ? ['|', 'f_last', '|', 'f_refused'] : []), '|', 'f_put', '|', 'f_disclose', '|', 'q_human'] },
      { style: 'best_worst', label: 'Best case / worst case', channel: 'cold_email', subject: 2, ids: ['f_onboarding', '|', 'f_became', '|', 'f_here', '|', 'f_best', '|', 'f_worst', '|', 'f_disclose', '|', 'q_next_site'] },
      { style: 'problem_first', label: 'Problem-first', channel: 'cold_email', subject: 0, ids: ['f_wanted', '|', ...(d ? ['f_counts'] : ['f_answered']), '|', 'f_built_here', '|', 'f_disclose', '|', 'q_hand_off'] },
      { style: 'direct', label: 'Founder to founder', channel: 'cold_email', subject: 2, ids: ['f_onboarding', '|', 'f_became', '|', 'f_here', '|', 'f_disclose', '|', 'f_offer', '|', 'q_meeting'] },
      { style: 'direct', label: 'LinkedIn connection', channel: 'linkedin_connect', subject: null, ids: ['f_connect'] },
      { style: 'direct', label: 'LinkedIn message', channel: 'linkedin_dm', subject: null, ids: ['f_became', '|', 'f_here', '|', 'q_before_after'] },
      { style: 'direct', label: 'First follow-up', channel: 'follow_up_1', subject: null, ids: ['f_dropped', '|', 'f_here', '|', 'q_next_site'] },
      { style: 'direct', label: 'Second follow-up', channel: 'follow_up_2', subject: null, ids: ['f_last_note', '|', ...(d ? ['f_same_page'] : ['f_here']), '|', 'opt_out'] },
    ]
  }
  return [
    { style: 'proof_first', label: 'Proof-first', channel: 'cold_email', subject: 0, ids: ['f_built', '|', 'f_example', '|', 'f_here', '|', 'q_verify_first'] },
    { style: 'best_worst', label: 'Best case / worst case', channel: 'cold_email', subject: 2, ids: ['f_built', '|', 'f_here', '|', 'f_best', '|', 'f_worst', '|', 'q_collect_check'] },
    { style: 'direct', label: 'LinkedIn connection', channel: 'linkedin_connect', subject: null, ids: ['f_connect'] },
    { style: 'direct', label: 'First follow-up', channel: 'follow_up_1', subject: null, ids: ['f_dropped', '|', 'f_here', '|', 'q_collect_check'] },
    { style: 'direct', label: 'Second follow-up', channel: 'follow_up_2', subject: null, ids: ['f_last_note', '|', 'f_here', '|', 'opt_out'] },
  ]
}

/** Founder-style checks on top of claim grounding: length, one question, no banned openers or closers, disclosure. */
export function validateFounder(v: Pick<OutreachVariation, 'channel' | 'subject' | 'body'>, f: Facts): CheckResult[] {
  const lib = sentenceLibrary(f)
  const leftover = uncoveredText(v.body, lib)
  const words = v.body.split(/\s+/).filter(Boolean).length
  const text = `${v.subject ?? ''}\n${v.body}`
  const banned = [...BANNED, ...FOUNDER_BANNED].filter((re) => re.test(text)).map((re) => re.source)
  const questions = (v.body.match(/\?/g) ?? []).length - (v.body.match(/"[^"]*\?"/g) ?? []).length
  const range: Record<OutreachVariation['channel'], [number, number]> = { cold_email: [30, 90], linkedin_connect: [5, 50], linkedin_dm: [10, 60], follow_up_1: [10, 60], follow_up_2: [5, 50] }
  const [lo, hi] = range[v.channel]
  const chars = v.body.length
  const needsDisclosure = !!f.customerSite && v.channel === 'cold_email'
  const disclosed = !needsDisclosure || /independent example/.test(v.body)
  const subjectOk = v.subject === null || founderSubjects(f).some((s) => s.text === v.subject)
  return [
    { id: 'claim_grounding', passed: leftover === '', detail: leftover ? `Unsupported text: "${leftover.slice(0, 120)}"` : 'Every sentence comes from the verified-fact library' },
    { id: 'subject_grounding', passed: subjectOk, detail: subjectOk ? 'Subject from the approved set' : `Unsupported subject: "${v.subject}"` },
    { id: 'no_hype', passed: banned.length === 0, detail: banned.length ? `Banned phrasing: ${banned.join(' | ')}` : 'No banned openers, closers or em dashes' },
    { id: 'one_question', passed: v.channel === 'linkedin_connect' || v.channel === 'follow_up_2' ? questions <= 1 : questions === 1, detail: `${questions} closing question${questions === 1 ? '' : 's'}` },
    { id: 'length', passed: words >= lo && words <= hi && (v.channel !== 'linkedin_connect' || chars <= 300), detail: `${words} words${v.channel === 'linkedin_connect' ? `, ${chars} characters (limit 300)` : ` (aim ${lo}-${hi})`}` },
    { id: 'disclosure', passed: disclosed, detail: disclosed ? (needsDisclosure ? 'Illustrative example disclosed' : 'No disclosure needed') : 'Missing the independent-example disclosure' },
  ]
}

export function founderVariations(o: Opportunity): { variations: OutreachVariation[]; subjects: ReturnType<typeof founderSubjects> } {
  const f = factsFor(o)
  const subjects = founderSubjects(f)
  const lib = sentenceLibrary(f)
  const variations = founderPlans(f).map((p) => {
    const { body, used } = assemble(lib, p.ids)
    const subject = p.subject === null ? null : subjects[p.subject]!.text
    const v = { channel: p.channel, subject, body }
    return {
      style: p.style,
      label: p.label,
      ...v,
      claims: used.filter((s) => s.evidence).map((s) => ({ text: s.text, evidence: s.evidence! })),
      proposedTime: p.ids.includes('q_meeting') ? proposedMeeting().iso : null,
      validation: validateFounder(v, f),
    }
  })
  return { variations, subjects }
}

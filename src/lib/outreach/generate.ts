import { z } from 'zod'
import type { CheckResult, JobRow, KnowledgeRow, Opportunity, OutreachDraft, OutreachPackage, PriceRow } from '../../types/index.ts'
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
  example: string
  exampleEvidence: string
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
  return { company, recipeLabel: recipe.label, sampleWork: recipe.sampleWork, rows: proof.rows.length, example, exampleEvidence }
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
  ]
}

export function subjectLibrary(f: Facts): string[] {
  const label = f.recipeLabel.toLowerCase()
  return [`Sample: ${label} for ${f.company}`, `Re: Sample: ${label} for ${f.company}`]
}

type Channel = OutreachDraft['channel']

/** Default compositions: sentence ids per channel, paragraphs separated by '|'. */
const PLANS: Record<Channel, { subject: number | null; ids: string[] }> = {
  cold_email: { subject: 0, ids: ['greet', '|', 'built_sample', 'rows_example', '|', 'link_full', '|', 'q_refresh'] },
  linkedin_connect: { subject: null, ids: ['built_small', 'offer_share'] },
  linkedin_followup: { subject: null, ids: ['thanks_connect', 'link_sample', '|', 'includes_example', 'download', 'q_fit'] },
  second_touch_email: { subject: 1, ids: ['link_followup', '|', 'opt_out'] },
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
  const base = (Object.keys(PLANS) as Channel[]).map((c) => draftFrom(c, PLANS[c].subject, PLANS[c].ids, f, 'template'))
  if (!llm) return { eligible: true, reason: gate.reason, drafts: base, requiresHumanApproval: true }
  const lib = sentenceLibrary(f)
  const out = await llm.json({
    system:
      'Compose four outreach drafts (cold_email, linkedin_connect, linkedin_followup, second_touch_email) by choosing sentence ids from the library, in order. ' +
      'Use "|" for a paragraph break. You cannot write new text. Pick subject 0 for first emails, 1 for follow-ups, null for LinkedIn. ' +
      'Return {"drafts":[{"channel","subject","sentences":[ids]}]}.',
    user: `LIBRARY (trusted):\n${lib.map((s) => `${s.id}: ${s.text}`).join('\n')}\n` + untrusted('COMPANY DESCRIPTION', o.research?.description ?? '', 600),
    schema: llmPlan,
  })
  if (!out) return { eligible: true, reason: gate.reason + ' (LLM unavailable or invalid; template drafts used.)', drafts: base, requiresHumanApproval: true }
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
  return { eligible: true, reason: gate.reason, drafts, requiresHumanApproval: true }
}

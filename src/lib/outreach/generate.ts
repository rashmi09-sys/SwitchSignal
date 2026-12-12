import { z } from 'zod'
import type { CheckResult, JobRow, KnowledgeRow, Opportunity, OutreachDraft, OutreachPackage, PriceRow } from '../../types/index.ts'
import { outreachAllowed } from '../qualification/qualify.ts'
import { RECIPES } from '../recipes/index.ts'
import { untrusted, type LLM } from '../llm/provider.ts'

export const PROOF_LINK = '{{PROOF_URL}}'

const BANNED = [
  /hope (this|you)[^.]*(finds|well)/i,
  /came across your (amazing|awesome|impressive)/i,
  /revolutioni[sz]e/i,
  /game[- ]?chang/i,
  /\bsynerg/i,
  /\b\d+\s?x\b(?!\w)/i,
  /\bROI\b/,
  /\bsave (you )?\d+%/i,
  /\bguarantee/i,
  /\bbest[- ]in[- ]class\b/i,
  /\bworld[- ]class\b/i,
  /\bunlike (firecrawl|competitors?)\b/i,
]

interface Facts {
  company: string
  recipeLabel: string
  sampleWork: string
  rows: number
  example: string
  exampleEvidence: string
  sourceHosts: string[]
  /** Every literal number a draft may contain. */
  numbers: Set<string>
  /** Every URL a draft may contain. */
  urls: Set<string>
}

function host(u: string): string {
  try {
    return new URL(u).hostname.replace(/^www\./, '')
  } catch {
    return u
  }
}

export function factsFor(o: Opportunity): Facts {
  const proof = o.proof!
  const recipe = RECIPES[proof.recipe]
  const company = o.prospect.name ?? o.research?.title?.split(/[|–—-]/)[0]?.trim() ?? o.prospect.domain
  let example = ''
  let exampleEvidence = ''
  const nums = new Set<string>([String(proof.rows.length)])
  if (proof.recipe === 'jobs') {
    const r = proof.rows[0] as JobRow
    example = `"${r.title}" in ${r.location}`
    exampleEvidence = r.jobUrl
  } else if (proof.recipe === 'pricing') {
    const r = proof.rows[0] as PriceRow
    example = `${r.product} at ${r.displayedPrice}`
    exampleEvidence = r.sourceUrl
    for (const row of proof.rows as PriceRow[]) for (const n of row.displayedPrice.match(/\d[\d,.]*/g) ?? []) nums.add(n)
  } else {
    const r = proof.rows[0] as KnowledgeRow
    example = `"${r.title}"`
    exampleEvidence = r.sourceUrl
  }
  for (const n of example.match(/\d[\d,.]*/g) ?? []) nums.add(n)
  for (const n of company.match(/\d[\d,.]*/g) ?? []) nums.add(n)
  const sourceHosts = [...new Set(proof.sources.map((s) => host(s.url)))]
  return {
    company,
    recipeLabel: recipe.label,
    sampleWork: recipe.sampleWork,
    rows: proof.rows.length,
    example,
    exampleEvidence,
    sourceHosts,
    numbers: nums,
    urls: new Set([PROOF_LINK, ...proof.sources.map((s) => s.url)]),
  }
}

/**
 * Checks a draft for invented numbers, links, banned hype and missing grounding.
 * Exported so tests can show fabricated drafts are rejected.
 */
export function validateDraft(d: Pick<OutreachDraft, 'channel' | 'body' | 'subject'>, f: Facts): CheckResult[] {
  const text = `${d.subject ?? ''}\n${d.body}`
  const withoutLinks = text.replace(/https?:\/\/\S+/g, ' ').replaceAll(PROOF_LINK, ' ')
  const numbers = (withoutLinks.match(/\d[\d,.]*\d|\d/g) ?? []).map((n) => n.replace(/[.,]$/, ''))
  const badNumbers = numbers.filter((n) => !f.numbers.has(n))
  const urls = (text.match(/https?:\/\/[^\s)>\]]+/g) ?? []).map((u) => u.replace(/[.,]$/, ''))
  const badUrls = urls.filter((u) => !f.urls.has(u))
  const banned = BANNED.filter((re) => re.test(text)).map((re) => re.source)
  const words = d.body.split(/\s+/).filter(Boolean).length
  const limits: Record<OutreachDraft['channel'], number> = { cold_email: 130, second_touch_email: 70, linkedin_connect: 55, linkedin_followup: 80 }
  return [
    { id: 'no_invented_numbers', passed: badNumbers.length === 0, detail: badNumbers.length ? `Numbers not in the proof: ${badNumbers.join(', ')}` : 'Every number comes from the proof' },
    { id: 'no_invented_links', passed: badUrls.length === 0, detail: badUrls.length ? `Links not in the proof: ${badUrls.join(', ')}` : 'Only the proof link and source pages' },
    { id: 'no_hype', passed: banned.length === 0, detail: banned.length ? `Banned phrasing: ${banned.join(' | ')}` : 'No banned phrasing' },
    { id: 'references_sample', passed: text.includes(f.example) || text.includes(PROOF_LINK), detail: 'Mentions the actual sample or links the proof page' },
    { id: 'length', passed: words <= limits[d.channel], detail: `${words} words (limit ${limits[d.channel]})` },
  ]
}

function templates(f: Facts): Array<Omit<OutreachDraft, 'validation' | 'method'>> {
  const evidence = `proof rows: ${f.rows}; example from ${f.exampleEvidence}`
  return [
    {
      channel: 'cold_email',
      subject: `Sample: ${f.recipeLabel.toLowerCase()} for ${f.company}`,
      body: `Hi,\n\nI put together ${f.sampleWork} so you can see the output before we talk. It has ${f.rows} records, including ${f.example}, each linked to the page it came from.\n\nThe data, sources and the exact Olostep requests to reproduce it are here: ${PROOF_LINK}\n\nWould it be useful if this refreshed on a schedule for the sources you care about?`,
      claims: [
        { text: `${f.rows} records`, evidence },
        { text: f.example, evidence: f.exampleEvidence },
      ],
    },
    {
      channel: 'linkedin_connect',
      subject: null,
      body: `Hi, I built a small ${f.recipeLabel.toLowerCase()} sample for ${f.company} with Olostep: ${f.rows} source-linked records, including ${f.example}. Happy to share it if useful.`,
      claims: [
        { text: `${f.rows} records`, evidence },
        { text: f.example, evidence: f.exampleEvidence },
      ],
    },
    {
      channel: 'linkedin_followup',
      subject: null,
      body: `Thanks for connecting. Here is the sample I mentioned: ${PROOF_LINK}\n\nIt includes ${f.example}. You can download it as JSON or CSV and rerun it with your own key. Is this the kind of data your team works with?`,
      claims: [{ text: f.example, evidence: f.exampleEvidence }],
    },
    {
      channel: 'second_touch_email',
      subject: `Re: Sample: ${f.recipeLabel.toLowerCase()} for ${f.company}`,
      body: `Hi, a quick follow-up on the sample: ${PROOF_LINK}\n\nIf it is not relevant, a one-word reply is fine and I will not follow up again.`,
      claims: [],
    },
  ]
}

const llmDrafts = z.object({
  drafts: z
    .array(z.object({ channel: z.enum(['cold_email', 'linkedin_connect', 'linkedin_followup', 'second_touch_email']), subject: z.string().nullable(), body: z.string().min(20).max(1200) }))
    .length(4),
})

/** Drafts only when the proof gate passes. Never sends anything. */
export async function generateOutreach(o: Opportunity, llm: LLM | null = null): Promise<OutreachPackage> {
  const gate = outreachAllowed(o)
  if (!gate.allowed) return { eligible: false, reason: gate.reason, drafts: [], requiresHumanApproval: true }
  const f = factsFor(o)
  const base = templates(f).map((d) => ({ ...d, method: 'template' as const, validation: validateDraft(d, f) }))
  if (!llm) return { eligible: true, reason: gate.reason, drafts: base, requiresHumanApproval: true }
  const out = await llm.json({
    system:
      `Write four short outreach drafts (cold_email, linkedin_connect, linkedin_followup, second_touch_email) that reference only the facts given. ` +
      `Use ${PROOF_LINK} as the only link. No compliments, no ROI or savings claims, no competitor comparisons, no invented numbers. ` +
      'Return {"drafts":[{"channel","subject","body"}]}.',
    user:
      `FACTS (trusted): company=${f.company}; sample=${f.sampleWork}; records=${f.rows}; example=${f.example}\n` +
      untrusted('COMPANY DESCRIPTION', o.research?.description ?? '', 600),
    schema: llmDrafts,
  })
  if (!out) return { eligible: true, reason: gate.reason + ' (LLM unavailable or invalid; template drafts used.)', drafts: base, requiresHumanApproval: true }
  // Keep each LLM draft only if it passes the same grounding checks; otherwise fall back per channel.
  const drafts = base.map((b) => {
    const l = out.drafts.find((d) => d.channel === b.channel)
    if (!l) return b
    const validation = validateDraft(l, f)
    return validation.every((c) => c.passed) ? { ...b, subject: l.subject, body: l.body, method: 'llm' as const, validation } : b
  })
  return { eligible: true, reason: gate.reason, drafts, requiresHumanApproval: true }
}

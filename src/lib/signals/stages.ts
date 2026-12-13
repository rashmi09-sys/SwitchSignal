/**
 * Signal stages, kept separate from buying intent.
 *
 * Before: every signal had to show company identity, a working re-test and no fix in progress at once, or it
 * was "rejected". That merged four different questions (is the pain real, can Olostep help, who is behind it,
 * is a message responsible) into one pass/fail. Here each question is answered on its own:
 *
 *   Discovered       relevant competitor problem detected (never a resting state after review)
 *   Research needed  genuine data-access problem Olostep could plausibly address, but no identified company
 *                    or no reproducible public evidence yet
 *   Opportunity      identified company + relevant pain + plausible Olostep fit
 *   Outreach ready   opportunity + verified Olostep evidence
 *   Dismissed        irrelevant, spam, stale, self-hosted with a fix in progress, or a problem Olostep does
 *                    not solve (SDK typing, MCP schema, billing fields)
 *
 * Explicit switching intent raises priority; it is never required, and it is never inferred.
 */

export type Stage = 'discovered' | 'research_needed' | 'opportunity' | 'outreach_ready' | 'dismissed'
export type Category = 'Reliability' | 'Performance' | 'Extraction quality' | 'Pricing' | 'Anti-bot limitations' | 'Developer experience' | 'Explicit switching intent'
export type Layer = 'Hosted API' | 'Self-hosted' | 'MCP integration' | 'SDK or library'

export interface SignalInput {
  title: string
  url: string
  repo?: string
  selfHosted?: boolean | null
  linkedFixes?: string[]
  companyName?: string | null
  retestOutcome?: string | null
  /** Public pages the reporter says are affected, from reading the issue. */
  affectedUrls?: string[]
  /** Screening reason for signals that were never examined. */
  screenedReason?: string | null
}

export interface StagedSignal {
  stage: Stage
  categories: Category[]
  layer: Layer
  olostepFit: boolean
  summary: string
  reason: string
  next: string | null
  priority: 'high' | 'normal'
}

const RULES: Array<[Category, RegExp]> = [
  ['Explicit switching intent', /\b(switch(ing)? (to|from|away)|alternative to|migrat(e|ing) (to|from)|moving away from|cancel(l?ing)? (my|our) (plan|subscription))\b/i],
  ['Pricing', /\b(price|pricing|cost|costs|billing|billed|charge[ds]?|credits?|402|payment|invoice|expensive)\b/i],
  ['Anti-bot limitations', /\b(anti-?bot|cloudflare|captcha|blocked|challenge|bot protection)\b/i],
  ['Performance', /\b(timeout|timed out|slow|latency|idles?|seconds?|\d+\s?s\b|hangs?|never return)/i],
  ['Extraction quality', /\b(pdf|extract(ion)?|markdown|empty|malformed|cut[- ]off|headers? only|only page headers|zip bytes|stale|redirect urls?|structured|truncat|preview)\b/i],
  ['Reliability', /\b(fails?|failure|error|never|loops? forever|silently|sometimes|returns? .*(stale|empty)|crash)/i],
  ['Developer experience', /\b(schema|outputschema|json-rpc|sdk|typing|types?|docs?|required on|field|hook|config)\b/i],
]

export function categorize(title: string): Category[] {
  const out = RULES.filter(([, re]) => re.test(title)).map(([c]) => c)
  // A cost word inside a field name ("creditsUsed") is a reporting bug, not a pricing complaint.
  if (out.includes('Pricing') && /creditsUsed|credit field/i.test(title) && !/\b(expensive|too much|charged twice|402)\b/i.test(title)) out.splice(out.indexOf('Pricing'), 1, 'Developer experience')
  return [...new Set(out)].slice(0, 3)
}

export function layerOf(s: Pick<SignalInput, 'title' | 'url' | 'selfHosted'>): Layer {
  if (s.selfHosted || /firecrawl-local|self-hosted|local deployment/i.test(s.title)) return 'Self-hosted'
  if (/mcp|tavily_extract|web_search_exa|firecrawl_scrape|json-rpc|claude code|tools? never return|hosted mcp/i.test(`${s.title} ${s.url}`)) return 'MCP integration'
  if (/crawl4ai|crawlee|AsyncUrlSeeder|Strategy|CrawlerRunConfig|sdk/i.test(`${s.title} ${s.url}`)) return 'SDK or library'
  return 'Hosted API'
}

/** Plain-language one-liners; the original title stays in the source details. */
export function summarize(title: string, cats: Category[]): string {
  const t = title.replace(/^\[(Bug|Feat)\]:?\s*/i, '').replace(/`/g, '')
  const lead: Partial<Record<Category, string>> = {
    'Anti-bot limitations': 'Pages blocked by bot protection',
    Performance: 'Requests are slow or time out',
    'Extraction quality': 'Returned content is incomplete or wrong',
    Reliability: 'Requests fail or return errors',
    Pricing: 'Billing or credit problem',
    'Developer experience': 'Integration or schema friction',
    'Explicit switching intent': 'Says they are switching provider',
  }
  const first = cats.find((c) => c !== 'Developer experience') ?? cats[0]
  const head = first ? lead[first] : 'Reported problem'
  const short = t.length > 70 ? `${t.slice(0, 67).trimEnd()}…` : t
  return `${head}: ${short}`
}

/** Can Olostep, a hosted scrape/crawl/search API, reasonably address this? */
function fits(layer: Layer, cats: Category[], title = ''): boolean {
  // Schema validation and missing response fields are integration bugs, whoever supplies the data.
  if (/outputschema|required on|creditsUsed/i.test(title)) return false
  const data = cats.some((c) => c === 'Anti-bot limitations' || c === 'Extraction quality' || c === 'Performance' || c === 'Reliability')
  if (!data) return false
  // Pure integration friction (schema validation, JSON-RPC shape) is not fixed by changing data provider.
  if (cats.length === 1 && cats[0] === 'Developer experience') return false
  return layer !== 'SDK or library' || cats.includes('Anti-bot limitations')
}

export function stageSignal(s: SignalInput): StagedSignal {
  const categories = categorize(s.title)
  const layer = layerOf(s)
  const summary = summarize(s.title, categories)
  const priority = categories.includes('Explicit switching intent') ? 'high' : 'normal'
  if (s.screenedReason) {
    return { stage: 'dismissed', categories, layer, olostepFit: false, summary, reason: s.screenedReason, next: null, priority }
  }
  const olostepFit = fits(layer, categories, s.title)
  const fixed = (s.linkedFixes?.length ?? 0) > 0
  if (layer === 'Self-hosted' && fixed) {
    return { stage: 'dismissed', categories, layer, olostepFit, summary, reason: 'Self-hosted, and a maintainer fix is already linked.', next: null, priority }
  }
  if (!olostepFit) {
    return { stage: 'dismissed', categories, layer, olostepFit, summary, reason: `${layer} problem that a different data provider would not fix.`, next: null, priority }
  }
  if (!s.companyName) {
    const repro = (s.affectedUrls?.length ?? 0) > 0
    return {
      stage: 'research_needed', categories, layer, olostepFit, summary,
      reason: repro ? 'Genuine data-access problem with a public page to test; no company named by the reporter.' : 'Genuine data-access problem; no company named and no public page to test.',
      next: repro ? 'Test the affected public page with Olostep' : 'Find an affected public URL',
      priority,
    }
  }
  if (s.retestOutcome !== 'OLOSTEP_SUCCEEDED') {
    return { stage: 'opportunity', categories, layer, olostepFit, summary, reason: 'Identified company with relevant pain; Olostep result not verified yet.', next: 'Test with Olostep', priority }
  }
  return { stage: 'outreach_ready', categories, layer, olostepFit, summary, reason: 'Identified company, relevant pain and a verified Olostep result.', next: 'Generate a proof-backed draft', priority }
}

export const STAGE_LABEL: Record<Stage, string> = {
  discovered: 'Discovered',
  research_needed: 'Research needed',
  opportunity: 'Opportunity',
  outreach_ready: 'Outreach ready',
  dismissed: 'Dismissed',
}

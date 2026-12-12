import { sameSite } from '../security/url.ts'
import type { CompanyResearch, OpportunityAssessment, ProofPlan, RelevanceLevel, Segment, Signal } from '../../types/index.ts'

/**
 * Business relevance, decided before any proof runs.
 *
 * A proof can work technically and still not matter. Live example (Rezora IO, 2026-12-12): a structured copy of
 * an AI calling agent's own documentation showed extraction works, but that company sells to real-estate and
 * home-services businesses. What it would care about is one of its customers' public websites turned into
 * source-linked knowledge its calling agent could answer from.
 *
 * Three questions stay separate and are never added together:
 *   technical proof (did extraction work), business relevance (why would they care), buying intent (any demand).
 */

const VERTICALS: Array<[string, RegExp]> = [
  ['real estate', /\breal[- ]estate\b|\brealtors?\b|\bbrokerages?\b|\bwholesal(ers?|ing)\b/i],
  ['home services', /\bhome[- ]services?\b|\bhvac\b|\bplumb(ers?|ing)\b|\broof(ers?|ing)\b|\belectricians?\b|\bcontractors?\b/i],
  ['dental and medical clinics', /\bdental\b|\bdentists?\b|\bclinics?\b|\bmedical practices?\b|\bpatients?\b/i],
  ['legal', /\blaw firms?\b|\battorneys?\b|\blawyers?\b|\blegal intake\b/i],
  ['restaurants and hospitality', /\brestaurants?\b|\bhotels?\b|\bhospitality\b/i],
  ['automotive dealers', /\b(auto|car) dealers(hips)?\b|\bdealerships?\b/i],
  ['insurance', /\binsurance (agents?|agencies|brokers?)\b/i],
  ['property management', /\bproperty manage(ment|rs?)\b|\blandlords?\b|\btenants?\b/i],
  ['e-commerce stores', /\bshopify stores?\b|\bonline stores?\b|\bd2c brands?\b/i],
]

const SERVICE_AGENT = /\b(voice|calling|phone|call|receptionist|support|sales|booking|appointment|intake|front[- ]desk|customer service)\s+(ai\s+)?(agents?|assistants?|bots?)\b|\bai (receptionist|calling|phone agent|voice agent|sales agent|support agent)\b|\banswers calls\b|\bbooks appointments\b/i
const PLATFORM = /\bbuilds? agents\b|\b(coordinate|orchestrate|deploy)s? (ai )?agents\b|\bagent (os|platform|harness|framework|infrastructure)\b|\bai agents?\b|\bknowledge (base|graph|infrastructure)\b|\bRAG\b|\b(ai|semantic|enterprise) search\b|\bdocumentation\b|\bcopilot\b|\bassistants?\b/i
const RECRUITING = /\brecruit(ing|ment|ers?)\b|\bhiring\b|\btalent\b|\bjob (board|listings?|postings?|search)\b|\bapplicant tracking\b|\bATS\b|\bstaffing\b/
const ECOM_INTEL = /\bpric(e|ing) (intelligence|monitoring|tracking)\b|\bcompetitor pric|\bassortment\b|\bdigital shelf\b|\bmarket intelligence\b|\be-?commerce (analytics|intelligence)\b/i

export interface RelevanceConfig {
  /** Sample customer websites per vertical, e.g. { 'real estate': ['https://a-brokerage.com'] }. Public pages only. */
  customerSites: Record<string, string[]>
  /** Other employers' public job boards, for recruiting platforms. */
  employerBoards: string[]
  /** Public competitor catalogs in the prospect's market, for pricing intelligence platforms. */
  competitorCatalogs: string[]
}

export function relevanceConfigFromEnv(env: NodeJS.ProcessEnv = process.env): RelevanceConfig {
  const list = (v: string | undefined) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  // SWITCHSIGNAL_CUSTOMER_SITES="real estate=https://a.com/|https://a.com/selling/;home services=https://c.com/"
  // The first URL per vertical is the site root; further URLs on the same site are pages to capture first.
  const customerSites: Record<string, string[]> = {}
  for (const part of (env.SWITCHSIGNAL_CUSTOMER_SITES ?? '').split(';')) {
    const [k, v] = part.split('=')
    if (k?.trim() && v) customerSites[k.trim().toLowerCase()] = v.split('|').map((s) => s.trim()).filter(Boolean)
  }
  return { customerSites, employerBoards: list(env.SWITCHSIGNAL_SAMPLE_JOB_BOARDS), competitorCatalogs: list(env.SWITCHSIGNAL_SAMPLE_CATALOGS) }
}

function hits(text: string, re: RegExp): string[] {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
  return [...new Set([...text.matchAll(g)].map((m) => m[0]))].slice(0, 3)
}

const ORDER: RelevanceLevel[] = ['strong', 'moderate', 'weak', 'none']
const better = (a: ProofPlan, b: ProofPlan) => ORDER.indexOf(a.relevance) - ORDER.indexOf(b.relevance)

/** Business relevance and the proof plans that follow from it. Runs on homepage research only; costs nothing. */
export function assessRelevance(r: CompanyResearch, cfg: RelevanceConfig): OpportunityAssessment['businessRelevance'] {
  const text = r.evidence.join(' \n ')
  const verticals = VERTICALS.filter(([, re]) => re.test(text)).map(([v]) => v)
  const plans: ProofPlan[] = []
  let segment: Segment = 'unsupported'
  let why = 'Nothing on the homepage matches a use case where a web-data sample would matter to this company.'
  let evidence: string[] = []

  const service = hits(text, SERVICE_AGENT)
  const recruiting = hits(text, RECRUITING)
  const ecom = hits(text, ECOM_INTEL)
  const platform = hits(text, PLATFORM)

  if (service.length && verticals.length) {
    segment = 'vertical_ai_agent'
    evidence = [...service, ...verticals]
    why = `It sells an AI agent ("${service[0]}") to ${verticals.join(' and ')} businesses. Its agents need each customer's own facts (services, areas, hours, FAQs), so a customer's public website turned into source-linked knowledge is the sample that would matter.`
    // One site: its root first, then any pages a person chose on that same site.
    const urls = verticals.flatMap((v) => cfg.customerSites[v] ?? [])
    const root = urls[0]
    const sites = root ? [root, ...urls.slice(1).filter((u) => sameSite(u, root))] : []
    plans.push({
      recipe: 'knowledge',
      target: 'customer_site',
      targets: sites,
      relevance: 'strong',
      rationale: `Knowledge built from a ${verticals[0]} business's public site, the kind of customer this company onboards.`,
      needs: sites.length ? null : `A public website of a ${verticals[0]} business. Provide one in SWITCHSIGNAL_CUSTOMER_SITES or approve finding one with an Olostep search.`,
    })
    plans.push({ recipe: 'knowledge', target: r.docsUrls.length ? 'own_docs' : 'own_site', targets: r.docsUrls.length ? r.docsUrls.slice(0, 1) : [r.homepageUrl], relevance: 'weak', rationale: 'Its own docs or site restructured. Shows extraction works, but it is not something this company would pay for.', needs: null })
  } else if (recruiting.length) {
    segment = 'recruiting_platform'
    evidence = recruiting
    why = `It describes itself with "${recruiting.join('", "')}". Fresh structured listings from other employers are what a recruiting product consumes.`
    plans.push({ recipe: 'jobs', target: 'employer_boards', targets: cfg.employerBoards.slice(0, 2), relevance: 'strong', rationale: 'Open roles from other employers\' public boards.', needs: cfg.employerBoards.length ? null : 'Public job boards of employers in its market (SWITCHSIGNAL_SAMPLE_JOB_BOARDS).' })
    if (r.jobBoardUrls.length) plans.push({ recipe: 'jobs', target: 'own_board', targets: r.jobBoardUrls, relevance: 'weak', rationale: 'Its own careers board. Proves parsing, but these are not the listings its product sells.', needs: null })
  } else if (ecom.length) {
    segment = 'ecommerce_intelligence'
    evidence = ecom
    why = `It sells "${ecom.join('", "')}". A dated price snapshot from stores in its customers' markets is the data it trades in.`
    plans.push({ recipe: 'pricing', target: 'competitor_catalogs', targets: cfg.competitorCatalogs.slice(0, 2), relevance: 'strong', rationale: 'A pricing snapshot from public stores its customers watch.', needs: cfg.competitorCatalogs.length ? null : 'Public catalogs in its customers\' market (SWITCHSIGNAL_SAMPLE_CATALOGS).' })
    if (r.catalogUrls.length) plans.push({ recipe: 'pricing', target: 'own_catalog', targets: r.catalogUrls, relevance: 'weak', rationale: 'Its own catalog. Not the data it sells.', needs: null })
  } else if (platform.length) {
    segment = 'agent_or_knowledge_platform'
    evidence = platform
    why = `It builds AI agents or knowledge products ("${platform.join('", "')}") that need clean, source-linked web content. A structured, cited dataset is close to its input, but without a known customer use the value is general.`
    plans.push({ recipe: 'knowledge', target: r.docsUrls.length ? 'own_docs' : 'own_site', targets: r.docsUrls.length ? r.docsUrls.slice(0, 1) : [r.homepageUrl], relevance: 'moderate', rationale: 'Source-linked knowledge from pages it knows well, so it can judge the quality directly.', needs: null })
  }

  plans.sort(better)
  const chosen = plans[0] ?? null
  return {
    level: chosen?.relevance ?? 'none',
    segment,
    servesVerticals: verticals,
    why,
    evidence,
    chosen,
    alternatives: plans.filter((p) => p !== chosen),
  }
}

/** Buying intent comes only from signals of demand. Product fit alone is 'none'. */
export function assessIntent(signals: Signal[]): OpportunityAssessment['buyingIntent'] {
  const explicit = signals.filter((s) => s.category === 'A_explicit_switching_intent')
  const indirect = signals.filter((s) => s.category === 'B_active_technical_pain' || s.category === 'C_commercial_friction')
  if (explicit.length) return { level: 'explicit', evidence: explicit.map((s) => s.sourceUrl), note: 'A public statement of looking for an alternative or switching.' }
  if (indirect.length) return { level: 'indirect', evidence: indirect.map((s) => s.sourceUrl), note: 'Reported pain or cost friction. Not the same as wanting to buy.' }
  return { level: 'none', evidence: [], note: 'No public signal of demand. This is a product-fit opportunity only.' }
}

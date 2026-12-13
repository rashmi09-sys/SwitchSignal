/**
 * Seller profile and ideal customer profile (ICP).
 *
 * The ICP is plain language ("AI voice agent companies serving healthcare and real estate businesses").
 * It becomes the Olostep search query, and every discovered company is compared against it using only the
 * text we actually have about that company. Missing information stays unknown; nothing is inferred.
 * ICP fit is a separate answer from proof relevance, buying intent and technical verification.
 */

export interface TargetingPrefs {
  industry?: string
  geography?: string
  companySize?: string
  buyerRole?: string
  exclusions?: string
}

export interface TargetingProfile {
  sellerWebsite: string
  icp: string
  prefs?: TargetingPrefs
}

export type IcpVerdict = 'match' | 'partial' | 'not_a_match' | 'unknown'

export interface IcpFit {
  verdict: IcpVerdict
  reason: string
  matched: string[]
  missing: string[]
  /** Facts the ICP asks for that the evidence cannot confirm (size, geography). Never guessed. */
  unknown: string[]
  suggestedBuyerRole: string
}

export const ICP_LABEL: Record<IcpVerdict, string> = { match: 'Match', partial: 'Partial match', not_a_match: 'Not a match', unknown: 'Unknown' }

/** Editable starting points for Olostep. Not derived from a live analysis of olostep.com. */
export const SUGGESTED_ICPS: Record<string, string[]> = {
  'olostep.com': [
    'AI voice agent companies serving healthcare and real estate businesses',
    'AI search and answer engines that need fresh web data',
    'Recruitment platforms that aggregate job listings',
    'E-commerce intelligence tools that track product prices',
  ],
}

/** Concept groups: any synonym in a group counts as evidence for that concept. */
const CONCEPTS: Array<[string, RegExp]> = [
  ['voice agents', /\b(voice|calling|calls?|phone|receptionist|ivr|speech)\b/i],
  ['AI', /\b(ai|artificial intelligence|llm|agents?|assistant|automation)\b/i],
  ['healthcare', /\b(health|healthcare|medical|clinic|clinics|dental|patients?|hospital|care)\b/i],
  ['real estate', /\b(real estate|realtors?|brokerages?|property|properties|home services|mortgages?|housing)\b/i],
  ['search', /\b(search|retrieval|answer engine|rag)\b/i],
  ['web data', /\b(web data|scrap\w*|crawl\w*|web pages?|websites?)\b/i],
  ['recruitment', /\b(recruit\w*|hiring|jobs?|talent|ats|staffing|candidates?)\b/i],
  ['e-commerce', /\b(e-?commerce|shop\w*|stores?|retail|catalog|merchants?)\b/i],
  ['pricing', /\b(pric\w*|price intelligence|competitor prices)\b/i],
  ['finance', /\b(financ\w*|bank\w*|fintech|insurance|lending|payments?)\b/i],
  ['legal', /\b(legal|law|attorneys?|lawyers?)\b/i],
  ['sales', /\b(sales|outbound|gtm|lead\w*|crm)\b/i],
]

const ROLE_BY_CONCEPT: Record<string, string> = {
  'voice agents': 'Head of Product or founder',
  search: 'Head of AI or engineering lead',
  recruitment: 'Head of Data or product lead',
  'e-commerce': 'Head of Data or pricing lead',
  pricing: 'Head of Data or pricing lead',
}

export function conceptsIn(text: string): string[] {
  return CONCEPTS.filter(([, re]) => re.test(text)).map(([c]) => c)
}

/** The ICP and preferences become the actual Olostep search query. Exclusions are applied after search. */
export function buildDiscoveryQuery(p: TargetingProfile): string {
  const parts = [p.icp.trim()]
  if (p.prefs?.industry?.trim()) parts.push(p.prefs.industry.trim())
  if (p.prefs?.geography?.trim()) parts.push(`in ${p.prefs.geography.trim()}`)
  if (!/compan(y|ies)|startups?|platforms?|tools?/i.test(p.icp)) parts.push('companies')
  return parts.join(' ').replace(/\s+/g, ' ').slice(0, 200)
}

export function suggestedBuyerRole(icp: string, override?: string): string {
  if (override?.trim()) return `${override.trim()} (your target role)`
  const c = conceptsIn(icp).find((x) => ROLE_BY_CONCEPT[x])
  return `${c ? ROLE_BY_CONCEPT[c] : 'Founder or product lead'} (suggested, not identified)`
}

/**
 * Compare one company against the ICP using only the evidence text given (homepage description, one-liner).
 * Empty evidence → unknown. Company size and geography are never guessed: if the ICP asks for them and the
 * evidence does not state them, they are listed as unknown and do not count for or against the match.
 */
export function matchIcp(evidence: string, p: TargetingProfile): IcpFit {
  const role = suggestedBuyerRole(p.icp, p.prefs?.buyerRole)
  const unknown: string[] = []
  if (p.prefs?.companySize?.trim()) unknown.push('company size')
  if (p.prefs?.geography?.trim() && !new RegExp(p.prefs.geography.trim().replace(/[^\w ]/g, ''), 'i').test(evidence)) unknown.push('geography')
  const text = evidence.trim()
  if (!text) return { verdict: 'unknown', reason: 'No website evidence yet. Research the company first.', matched: [], missing: [], unknown, suggestedBuyerRole: role }
  const excl = (p.prefs?.exclusions ?? '').split(/[,;]/).map((x) => x.trim()).filter(Boolean)
  const hitExcl = excl.find((x) => new RegExp(`\\b${x.replace(/[^\w ]/g, '')}\\b`, 'i').test(text))
  const want = [...new Set([...conceptsIn(p.icp), ...conceptsIn(p.prefs?.industry ?? '')])]
  if (hitExcl) return { verdict: 'not_a_match', reason: `Excluded: mentions "${hitExcl}".`, matched: [], missing: want, unknown, suggestedBuyerRole: role }
  if (!want.length) return { verdict: 'unknown', reason: 'The ICP has no terms we can check against website text. Add an industry or product type.', matched: [], missing: [], unknown, suggestedBuyerRole: role }
  const have = conceptsIn(text)
  const matched = want.filter((c) => have.includes(c))
  const missing = want.filter((c) => !have.includes(c))
  const verdict: IcpVerdict = missing.length === 0 ? 'match' : matched.length ? 'partial' : 'not_a_match'
  const reason = verdict === 'match'
    ? `Website text mentions ${matched.join(', ')}.`
    : verdict === 'partial'
      ? `Mentions ${matched.join(', ')}; no evidence of ${missing.join(', ')}.`
      : `No evidence of ${missing.join(', ')} in the website text.`
  return { verdict, reason, matched, missing, unknown, suggestedBuyerRole: role }
}

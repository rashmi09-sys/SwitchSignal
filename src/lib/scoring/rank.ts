import type { Opportunity, OpportunityExplanation, ScoreDimension, Signal } from '../../types/index.ts'
import { outreachAllowed } from '../qualification/qualify.ts'

/**
 * Transparent ranking heuristics. These are not probabilities and are not validated against outcomes.
 * A failed or partial proof is never eligible, whatever its other dimensions.
 */
export function score(o: Opportunity, now = new Date()): NonNullable<Opportunity['score']> {
  const selScore = o.selection?.recipe ? (o.selection.scores[o.selection.recipe] ?? 0) : 0
  const strongest = strongestSignal(o.signals)
  const dims: ScoreDimension[] = [
    { id: 'icp_relevance', max: 3, score: Math.min(3, selScore), why: o.selection?.rationale ?? 'No recipe selected' },
    { id: 'evidence_strength', max: 3, score: Math.min(3, o.research?.evidence.length ? Math.ceil(o.research.evidence.length / 2) : 0), why: `${o.research?.evidence.length ?? 0} phrases copied from the company's own site` },
    recency(strongest, now),
    {
      id: 'explicit_intent',
      max: 3,
      score: strongest ? ({ A_explicit_switching_intent: 3, B_active_technical_pain: 2, C_commercial_friction: 1, D_potential_fit: 0, E_insufficient_evidence: 0 } as const)[strongest.category] : 0,
      why: strongest ? `Strongest signal: ${strongest.category.replace(/_/g, ' ')}` : 'No buying signal. This is product fit only.',
    },
    {
      id: 'proof_quality',
      max: 3,
      score: o.proof?.status === 'VERIFIED' ? (o.proof.rows.length >= 5 ? 3 : 2) : o.proof?.status === 'PARTIAL' ? 1 : 0,
      why: o.proof ? `${o.proof.status}: ${o.proof.summary}` : 'No proof run',
    },
    {
      id: 'company_association',
      max: 2,
      score: o.signals.length === 0 ? 2 : strongest?.identityConfidence === 'verified' ? 2 : strongest?.identityConfidence === 'probable' ? 1 : 0,
      why: o.signals.length === 0 ? `Company supplied by ${o.prospect.discoverySource}` : `Identity confidence: ${strongest?.identityConfidence ?? 'none'}`,
    },
  ]
  const eligible = outreachAllowed(o).allowed && o.state === 'READY_FOR_REVIEW'
  return { total: dims.reduce((s, d) => s + d.score, 0), dimensions: dims, eligible }
}

function strongestSignal(signals: Signal[]): Signal | null {
  const order = ['A_explicit_switching_intent', 'B_active_technical_pain', 'C_commercial_friction', 'D_potential_fit', 'E_insufficient_evidence']
  return [...signals].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category))[0] ?? null
}

function recency(s: Signal | null, now: Date): ScoreDimension {
  if (!s?.publishedAt) return { id: 'signal_recency', max: 2, score: 0, why: 'No dated signal' }
  const days = (now.getTime() - Date.parse(s.publishedAt)) / 86_400_000
  return { id: 'signal_recency', max: 2, score: days <= 30 ? 2 : days <= 120 ? 1 : 0, why: `Signal is ${Math.round(days)} days old` }
}

const TECH: Record<string, number> = { VERIFIED: 3, PARTIAL: 2, INSUFFICIENT_EVIDENCE: 1, FAILED: 0, NOT_RUN: 0 }
const REL: Record<string, number> = { strong: 3, moderate: 2, weak: 1, none: 0 }
const INTENT: Record<string, number> = { explicit: 2, indirect: 1, none: 0 }

/**
 * Ordered by separate keys, never a blended number: eligible first, then business relevance, technical proof and
 * buying intent, in that order. `score.total` only breaks exact ties and is for display.
 * Records from before Phase 2C have no assessment and sort as if every dimension were unknown (0).
 */
export function rank(opps: Opportunity[]): Opportunity[] {
  const key = (o: Opportunity) => [
    Number(o.score?.eligible ?? false),
    REL[o.assessment?.businessRelevance.level ?? 'none'] ?? 0,
    TECH[o.assessment?.technicalProof.status ?? o.proof?.status ?? 'NOT_RUN'] ?? 0,
    INTENT[o.assessment?.buyingIntent.level ?? 'none'] ?? 0,
    o.score?.total ?? 0,
  ]
  return [...opps].sort((a, b) => {
    const ka = key(a)
    const kb = key(b)
    for (let i = 0; i < ka.length; i++) if (kb[i]! !== ka[i]!) return kb[i]! - ka[i]!
    return 0
  })
}

export function explain(o: Opportunity): OpportunityExplanation {
  const gate = outreachAllowed(o)
  const sample = o.proof?.rows[0] as Record<string, unknown> | undefined
  return {
    whyThisCompany: o.research?.description ?? o.research?.title ?? `Listed by ${o.prospect.discoverySource}`,
    whyThisProblem: o.selection?.rationale ?? 'No supported use case identified',
    whyNow: o.signals.length ? `Public signal dated ${o.signals[0]!.publishedAt ?? 'unknown'}` : 'No time-sensitive signal. This is a product-fit opportunity, not evidence of buying intent.',
    whatWeProved: o.proof?.status === 'VERIFIED' ? `${o.proof.summary}. Example: ${sample ? JSON.stringify(Object.fromEntries(Object.entries(sample).slice(0, 3))) : 'n/a'}` : (o.proof?.summary ?? 'Nothing yet'),
    whatIsUncertain: o.assessment
      ? `Business relevance: ${o.assessment.businessRelevance.level}. Buying intent: ${o.assessment.buyingIntent.level} (${o.assessment.buyingIntent.note}) Who owns the decision and whether they already have a provider are unknown.`
      : 'Whether the company needs this data now, who owns the decision, and whether they already have a provider.',
    nextStep: gate.allowed ? 'Review the proof page and drafts, then decide whether to send.' : `Do not reach out. ${o.rejection?.explanation ?? gate.reason}`,
  }
}

import { createHash, randomUUID } from 'node:crypto'
import type { IllustrativeSample, KnowledgeRow, Opportunity, ProofRecord, Prospect, RecipeRow } from '../../types/index.ts'
import type { OlostepClient } from '../olostep/client.ts'
import { OlostepError } from '../olostep/errors.ts'
import { scrapeCapture } from '../recipes/capture.ts'
import { RECIPES } from '../recipes/index.ts'
import { researchFromCapture, selectRecipe, type SelectionConfig } from '../research/company.ts'
import { assessIntent, assessRelevance, type RelevanceConfig } from '../research/relevance.ts'
import { runAgentDemo, type AgentDemo } from '../agent/answer.ts'
import { checkPublicUrl, domainKey, isTestFixtureHost } from '../security/url.ts'
import { reject, stateAfterProof, transition } from '../qualification/qualify.ts'
import { generateOutreach } from '../outreach/generate.ts'
import { buildProofPage } from '../proof/page.ts'
import { explain, score } from '../scoring/rank.ts'
import type { LLM } from '../llm/provider.ts'
import type { Store } from '../storage/store.ts'

export interface PipelineDeps {
  client: OlostepClient
  store: Store
  llm: LLM | null
  selection: SelectionConfig
  now?: () => Date
  /** Lets developers run recipes on parser test sites. Such runs are always rejected as prospects. */
  allowTestFixtures?: boolean
  /** Sample customer sites per vertical. Employer boards and catalogs come from `selection`. */
  customerSites?: RelevanceConfig['customerSites']
  /**
   * When the most relevant proof cannot run (no sample customer site), run a weaker one anyway.
   * Off by default: credits are not spent on a sample the prospect would not care about.
   */
  allowWeakProof?: boolean
}

export function prospectId(domain: string): string {
  return 'p_' + createHash('sha256').update(domain).digest('hex').slice(0, 16)
}

export function makeProspect(website: string, source: string, rank: number | null = null, name: string | null = null, now = new Date()): Prospect | { error: string } {
  const c = checkPublicUrl(website)
  if (!c.ok) return { error: c.reason }
  const domain = domainKey(c.url.toString())!
  return { id: prospectId(domain), domain, website: c.url.origin + '/', name, discoverySource: source, discoveredAt: now.toISOString(), listingRank: rank }
}

function newOpportunity(p: Prospect, now: Date): Opportunity {
  return {
    id: 'o_' + randomUUID().replace(/-/g, '').slice(0, 20),
    prospect: p,
    state: 'DISCOVERED',
    history: [{ state: 'DISCOVERED', at: now.toISOString(), note: `From ${p.discoverySource}` }],
    research: null,
    selection: null,
    proof: null,
    signals: [],
    rejection: null,
    outreach: null,
    score: null,
    explanation: null,
    proofPageToken: null,
  }
}

function fatalRejection(e: unknown) {
  if (e instanceof OlostepError && ['credits_exhausted', 'halted', 'budget_refused'].includes(e.errorClass)) return reject('credit_limit_reached', e.message)
  return null
}

/**
 * Prospect URL -> research -> recipe -> proof -> verification -> qualification -> outreach -> proof page.
 * Every step is recorded in the opportunity history. Nothing is sent or published.
 */
export async function runProspect(prospect: Prospect, deps: PipelineDeps): Promise<Opportunity> {
  const now = deps.now ?? (() => new Date())
  const o = newOpportunity(prospect, now())
  const pid = prospect.id
  const finish = () => {
    o.score = score(o, now())
    o.explanation = explain(o)
    deps.store.saveOpportunity(o)
    return o
  }

  const fixture = isTestFixtureHost(prospect.domain)
  if (fixture && !deps.allowTestFixtures) {
    o.rejection = reject('test_fixture_not_a_prospect')
    transition(o, 'REJECTED', o.rejection.explanation, now())
    return finish()
  }

  try {
    transition(o, 'RESEARCHING', 'Reading the homepage through Olostep', now())
    const requests: ProofRecord['requests'] = []
    const home = await scrapeCapture(deps.client, prospect.website, ['html', 'markdown'], pid, now, requests)
    o.research = researchFromCapture(pid, home)
    if (!o.research.evidence.length) {
      o.rejection = reject('insufficient_public_evidence', 'The homepage had no title, description or headings to read.')
      transition(o, 'INSUFFICIENT_EVIDENCE', o.rejection.explanation, now())
      return finish()
    }

    // Business relevance first: decide what would matter to this company before spending on a proof.
    const relevanceCfg: RelevanceConfig = { customerSites: deps.customerSites ?? {}, employerBoards: deps.selection.sampleJobBoards, competitorCatalogs: deps.selection.sampleCatalogs }
    const relevance = assessRelevance(o.research, relevanceCfg)
    o.assessment = { technicalProof: { status: 'NOT_RUN', summary: 'No proof has run yet.' }, businessRelevance: relevance, buyingIntent: assessIntent(o.signals) }
    const scores = selectRecipe(o.research, deps.selection).scores
    if (!relevance.chosen) {
      o.selection = { recipe: null, targets: [], rationale: relevance.why, method: 'deterministic', scores }
      o.rejection = reject('irrelevant_industry')
      transition(o, 'REJECTED', o.rejection.explanation, now())
      return finish()
    }
    let plan = relevance.chosen
    if (plan.needs || !plan.targets.length) {
      const fallback = relevance.alternatives.find((p) => !p.needs && p.targets.length)
      if (!(deps.allowWeakProof && fallback)) {
        o.selection = { recipe: plan.recipe, targets: [], rationale: `${relevance.why} Waiting for: ${plan.needs}`, method: 'deterministic', scores }
        transition(o, 'RECIPE_SELECTED', `Most relevant proof chosen (${plan.target}), but it cannot run yet: ${plan.needs}`, now())
        o.rejection = reject('needs_customer_sample', plan.needs ?? undefined)
        return finish()
      }
      plan = fallback
    }
    o.selection = { recipe: plan.recipe, targets: plan.targets, rationale: `${plan.rationale} (${plan.relevance} relevance: ${relevance.why})`, method: 'deterministic', scores }
    o.assessment.businessRelevance = { ...relevance, level: plan.relevance, chosen: plan, alternatives: [relevance.chosen, ...relevance.alternatives].filter((p) => p !== plan) }
    transition(o, 'RECIPE_SELECTED', o.selection.rationale, now())

    const recipe = RECIPES[o.selection.recipe!]
    transition(o, 'PROOF_RUNNING', `Running ${recipe.label} on ${o.selection.targets.join(', ')}`, now())
    const startedAt = now().toISOString()
    const startIdx = deps.client.ledger.events.length
    const purpose = plan.target === 'customer_site' ? 'customer_site' : 'docs'
    const collected = await recipe.collect({ client: deps.client, prospectId: pid, targets: o.selection.targets, now, purpose })
    const candidates = recipe.extract(collected.captures, purpose)
    const v = recipe.verify(candidates, collected.captures, purpose)
    // Customer-site samples: label the business as an illustration and show what a calling agent could do with the data.
    let illustrative: IllustrativeSample | null = null
    let agentDemo: AgentDemo | null = null
    if (purpose === 'customer_site') {
      const root = new URL(o.selection.targets[0]!)
      const vertical = relevance.servesVerticals.find((x) => (deps.customerSites?.[x] ?? []).length) ?? relevance.servesVerticals[0] ?? 'business'
      illustrative = {
        business: root.hostname.replace(/^www\./, ''),
        website: root.origin + '/',
        vertical,
        notice: `Illustrative example only. ${root.hostname.replace(/^www\./, '')} is a public ${vertical} website, chosen as an example of the kind of business ${prospect.name ?? prospect.domain} serves. No relationship between that business and ${prospect.name ?? prospect.domain}, or with us, is known or implied, and the business has not been contacted.`,
      }
      if (v.status === 'VERIFIED') {
        agentDemo = runAgentDemo(vertical, v.rows as unknown as KnowledgeRow[])
        if (agentDemo)
          v.checks.push({
            id: 'agent_demo',
            passed: agentDemo.passed,
            detail: agentDemo.passed
              ? `${agentDemo.answers.length} caller questions answered from verified sections with citations; an unsupported question was declined`
              : 'The calling-agent demonstration did not answer every question from verified data, or answered one it should have declined',
          })
      }
    }
    const proofEvents = deps.client.ledger.events.slice(startIdx)
    o.proof = {
      id: 'pr_' + randomUUID().replace(/-/g, '').slice(0, 16),
      prospectId: pid,
      recipe: recipe.id,
      status: v.status,
      rows: v.rows as RecipeRow[],
      droppedRows: v.dropped,
      checks: v.checks,
      sources: collected.captures.map(({ url, capturedAt, via, requestId, statusCode }) => ({ url, capturedAt, via, requestId, statusCode })),
      requests: collected.requests,
      startedAt,
      finishedAt: now().toISOString(),
      credits: deps.client.ledger.summary((e) => proofEvents.includes(e)),
      summary: v.summary + (collected.notes.length ? ` Notes: ${collected.notes.join(' ')}` : ''),
      illustrative,
      agentDemo,
    }

    const next = stateAfterProof(o.proof, candidates.length)
    o.rejection = next.rejection
    transition(o, next.state, o.proof.summary, now())
    o.assessment.technicalProof = { status: o.proof.status, summary: o.proof.summary }

    // A working proof with weak relevance is still not a pitch. Technical and business outcomes stay separate.
    if (o.state === 'VERIFIED' && o.assessment.businessRelevance.level !== 'strong' && o.assessment.businessRelevance.level !== 'moderate') {
      o.rejection = reject('weak_business_relevance', o.assessment.businessRelevance.chosen?.rationale)
      transition(o, 'REJECTED', o.rejection.explanation, now())
    }

    if (fixture) {
      // Parser demonstration only. Never an opportunity, never outreach.
      o.rejection = reject('test_fixture_not_a_prospect')
      if (o.state !== 'REJECTED') transition(o, 'REJECTED', o.rejection.explanation, now())
      return finish()
    }

    if (o.state === 'VERIFIED') {
      o.outreach = await generateOutreach(o, deps.llm)
      const page = buildProofPage(o, now())
      deps.store.saveProofPage(page)
      o.proofPageToken = page.token
      transition(o, 'READY_FOR_REVIEW', 'Proof page drafted and outreach written. Waiting for human review. Nothing has been sent.', now())
    } else {
      o.outreach = await generateOutreach(o, null)
    }
    return finish()
  } catch (e) {
    const credit = fatalRejection(e)
    o.rejection = credit ?? { reason: 'extraction_failure', explanation: e instanceof Error ? e.message : String(e) }
    o.history.push({ state: 'ERROR', at: now().toISOString(), note: o.rejection.explanation })
    o.state = 'ERROR'
    return finish()
  }
}

/** Worst-case credit estimate before running, from the documented per-call estimates. */
export function estimateProspectCredits(): Record<string, { credits: number; basis: string }> {
  return {
    research: { credits: 1, basis: '1 homepage scrape' },
    knowledge: { credits: 6, basis: '1 map (cost undocumented, assumed 1) + up to 5 page scrapes' },
    jobs: { credits: 2, basis: 'Up to 2 job board scrapes' },
    pricing: { credits: 2, basis: 'Up to 2 catalog page scrapes' },
  }
}

// Shared contracts. The engine, CLI and a future Next.js frontend all consume these.
// Keep them framework-free.

export type RecipeId = 'knowledge' | 'jobs' | 'pricing'

/** Lifecycle of one opportunity. Technical verification and commercial qualification stay separate. */
export type OpportunityState =
  | 'DISCOVERED'
  | 'RESEARCHING'
  | 'RECIPE_SELECTED'
  | 'PROOF_RUNNING'
  | 'VERIFIED'
  | 'PARTIAL'
  | 'REJECTED'
  | 'INSUFFICIENT_EVIDENCE'
  | 'READY_FOR_REVIEW'
  | 'ERROR'

export type ProofStatus = 'VERIFIED' | 'PARTIAL' | 'FAILED' | 'INSUFFICIENT_EVIDENCE' | 'UNSUPPORTED'

/** Outcome when a competitor complaint is re-tested with Olostep (Mode A). */
export type ComplaintTestOutcome = 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'FAILED' | 'INCONCLUSIVE' | 'UNSUPPORTED'

export type RejectionReason =
  | 'insufficient_public_evidence'
  | 'unsupported_business_requirement'
  | 'extraction_failure'
  | 'incorrect_output'
  | 'missing_required_fields'
  | 'duplicate_prospect'
  | 'irrelevant_industry'
  | 'resolved_competitor_issue'
  | 'unverified_company_association'
  | 'stale_buying_signal'
  | 'credit_limit_reached'
  | 'no_measurable_value'
  | 'test_fixture_not_a_prospect'
  | 'invalid_url'
  | 'needs_customer_sample'
  | 'weak_business_relevance'

export interface Rejection {
  reason: RejectionReason
  /** Plain-language explanation a GTM teammate can read. */
  explanation: string
}

// ---------- Evidence ----------

export interface SourceCapture {
  url: string
  /** UTC capture time from our own clock at the moment Olostep returned. */
  capturedAt: string
  /** How this content was obtained. */
  via: 'olostep_scrape' | 'olostep_map' | 'olostep_batch' | 'replay_fixture'
  /** Olostep request id when available. */
  requestId: string | null
  markdown: string | null
  html: string | null
  statusCode: number | null
}

export interface CheckResult {
  id: string
  passed: boolean
  /** Human-readable detail, shown on proof pages and in rejections. */
  detail: string
}

export interface RowIssue {
  row: number
  check: string
  detail: string
}

// ---------- Recipe rows ----------

export interface KnowledgeRow {
  title: string
  category: string
  sourceUrl: string
  content: string
  /** Verbatim passage copied from the source markdown. */
  excerpt: string
  extractedAt: string
}

export interface JobRow {
  company: string
  title: string
  location: string
  /** Only set when the source states it. Never inferred. */
  remote: 'remote' | 'hybrid' | 'onsite' | null
  department: string | null
  employmentType: string | null
  /** Only set when the source publishes it. */
  salary: string | null
  jobUrl: string
  sourceUrl: string
  extractedAt: string
}

export interface PriceRow {
  product: string
  displayedPrice: string
  amount: number
  currency: string
  availability: string | null
  productUrl: string | null
  sourceUrl: string
  extractedAt: string
}

export type RecipeRow = KnowledgeRow | JobRow | PriceRow

// ---------- Prospects and research ----------

export interface Prospect {
  id: string
  domain: string
  website: string
  name: string | null
  /** Where we found this company, e.g. "csv:yc-ai-2026-12-12.csv row 4". */
  discoverySource: string
  discoveredAt: string
  listingRank: number | null
}

export interface CompanyResearch {
  prospectId: string
  homepageUrl: string
  title: string | null
  description: string | null
  /** Sentences or phrases copied from the site that drove recipe selection. */
  evidence: string[]
  docsUrls: string[]
  jobBoardUrls: string[]
  catalogUrls: string[]
  /** True when the site is a known parser test storefront. */
  isTestFixture: boolean
  method: 'deterministic' | 'llm'
}

export interface RecipeSelection {
  recipe: RecipeId | null
  targets: string[]
  /** Why this recipe, in plain language, grounded in research evidence. */
  rationale: string
  method: 'deterministic' | 'llm'
  scores: Record<RecipeId, number>
}

// ---------- Assessment: three separate questions, never one score ----------

export type RelevanceLevel = 'strong' | 'moderate' | 'weak' | 'none'
export type IntentLevel = 'explicit' | 'indirect' | 'none'

/** Who the prospect is commercially, read from its own site. */
export type Segment = 'vertical_ai_agent' | 'agent_or_knowledge_platform' | 'recruiting_platform' | 'ecommerce_intelligence' | 'unsupported'

/** One way to prove value, and how much it would matter to this prospect. */
export interface ProofPlan {
  recipe: RecipeId
  /** Whose pages the sample is built from. */
  target: 'customer_site' | 'own_docs' | 'own_site' | 'employer_boards' | 'own_board' | 'competitor_catalogs' | 'own_catalog'
  targets: string[]
  relevance: RelevanceLevel
  rationale: string
  /** Set when the plan cannot run yet, e.g. no sample customer site for this vertical. */
  needs: string | null
}

export interface OpportunityAssessment {
  /** 1. Did extraction work? Set only after a proof runs. */
  technicalProof: { status: ProofStatus | 'NOT_RUN'; summary: string }
  /** 2. Why would this company care about the sample? */
  businessRelevance: {
    level: RelevanceLevel
    segment: Segment
    servesVerticals: string[]
    why: string
    /** Phrases copied from the prospect's site. */
    evidence: string[]
    chosen: ProofPlan | null
    alternatives: ProofPlan[]
  }
  /** 3. Is there evidence of actual demand? Product fit alone is 'none'. */
  buyingIntent: { level: IntentLevel; evidence: string[]; note: string }
}

// ---------- Proof ----------

export interface ProofRecord<R extends RecipeRow = RecipeRow> {
  id: string
  prospectId: string
  recipe: RecipeId
  status: ProofStatus
  rows: R[]
  /** Rows extracted but dropped by verification, with reasons. Never shipped. */
  droppedRows: RowIssue[]
  checks: CheckResult[]
  sources: Array<Pick<SourceCapture, 'url' | 'capturedAt' | 'via' | 'requestId' | 'statusCode'>>
  /** Exact Olostep request bodies, used for reproducible code. No secrets. */
  requests: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }>
  startedAt: string
  finishedAt: string
  credits: CreditSummary
  summary: string
  /**
   * Set when the sample was built from a third-party business chosen only as an example of the prospect's
   * customers (Phase 2C). There is no relationship with that business, and it has not been contacted.
   */
  illustrative?: IllustrativeSample | null
  /** Calling-agent demonstration answered only from the verified rows. */
  agentDemo?: import('../lib/agent/answer.ts').AgentDemo | null
}

export interface IllustrativeSample {
  business: string
  website: string
  vertical: string
  notice: string
}

// ---------- Credits ----------

export type CreditCertainty = 'actual' | 'estimated' | 'unknown'

export interface CreditEvent {
  runId: string
  prospectId: string | null
  method: 'GET' | 'POST'
  endpoint: string
  requestedAt: string
  durationMs: number
  status: number | 'network_error' | 'refused_by_budget' | 'cache_hit'
  /** From credits_consumed. null means Olostep did not report it. Never coerced to zero. */
  actualCredits: number | null
  estimatedCredits: number | null
  estimateBasis: string
  /**
   * Whether this attempt can have been billed. 'not_charged' for definite refusals (4xx, 429, GET failures),
   * 'ambiguous' when a chargeable request may have run (no response, 5xx on POST). Ambiguous counts at its estimate.
   */
  outcome: 'charged' | 'not_charged' | 'ambiguous' | 'not_sent'
  retryCount: number
  cache: 'hit' | 'miss' | 'bypass'
  errorClass: string | null
  requestId: string | null
}

export interface CreditSummary {
  actual: number
  /** Estimates for calls where Olostep did not report a cost. */
  estimatedUnreported: number
  /** Calls with neither an actual nor an estimated cost. */
  unknownCalls: number
  /** Calls that may or may not have been billed. Counted at their estimate. */
  ambiguousCalls: number
  calls: number
  cacheHits: number
  /** True only when every billable call reported an actual cost. */
  complete: boolean
}

// ---------- Outreach ----------

export interface OutreachDraft {
  channel: 'cold_email' | 'linkedin_connect' | 'linkedin_followup' | 'second_touch_email'
  subject: string | null
  body: string
  /** Evidence each factual claim traces to. */
  claims: Array<{ text: string; evidence: string }>
  method: 'template' | 'llm'
  validation: CheckResult[]
}

export interface OutreachPackage {
  eligible: boolean
  /** Why outreach was or was not produced. */
  reason: string
  drafts: OutreachDraft[]
  /** Founder-style alternatives (proof-first, best case / worst case, problem-first, direct). Same fact library. */
  variations?: OutreachVariation[]
  /** Three subject lines, each from a different angle. */
  subjects?: Array<{ angle: 'result' | 'observation' | 'business'; text: string }>
  /** Always true. Nothing is ever sent automatically. */
  requiresHumanApproval: true
}

export interface OutreachVariation {
  style: 'proof_first' | 'best_worst' | 'problem_first' | 'direct'
  label: string
  channel: 'cold_email' | 'linkedin_connect' | 'linkedin_dm' | 'follow_up_1' | 'follow_up_2'
  subject: string | null
  body: string
  claims: Array<{ text: string; evidence: string }>
  /** A proposed meeting time is only a suggestion: editable, availability never checked. */
  proposedTime: string | null
  validation: CheckResult[]
}

// ---------- Ranking ----------

export interface ScoreDimension {
  id: 'icp_relevance' | 'evidence_strength' | 'signal_recency' | 'explicit_intent' | 'proof_quality' | 'company_association'
  score: number
  max: number
  why: string
}

export interface OpportunityExplanation {
  whyThisCompany: string
  whyThisProblem: string
  whyNow: string
  whatWeProved: string
  whatIsUncertain: string
  nextStep: string
}

export interface Opportunity {
  id: string
  prospect: Prospect
  state: OpportunityState
  history: Array<{ state: OpportunityState; at: string; note: string }>
  research: CompanyResearch | null
  selection: RecipeSelection | null
  proof: ProofRecord | null
  signals: Signal[]
  rejection: Rejection | null
  outreach: OutreachPackage | null
  score: { total: number; dimensions: ScoreDimension[]; eligible: boolean } | null
  explanation: OpportunityExplanation | null
  proofPageToken: string | null
  /** Technical proof, business relevance and buying intent, kept apart. Added in Phase 2C; optional for older records. */
  assessment?: OpportunityAssessment | null
}

// ---------- Signals (Mode A) ----------

export type SignalCategory =
  | 'A_explicit_switching_intent'
  | 'B_active_technical_pain'
  | 'C_commercial_friction'
  | 'D_potential_fit'
  | 'E_insufficient_evidence'

export interface Signal {
  id: string
  sourceUrl: string
  sourceType: 'github_issue' | 'company_website' | 'other'
  publishedAt: string | null
  capturedAt: string
  excerpt: string
  reportedProblem: string
  category: SignalCategory
  companyAssociation: { company: string | null; evidence: string | null }
  identityConfidence: 'verified' | 'probable' | 'none'
  technicallyTestable: boolean
  stillRelevant: boolean | null
  /** What the source states. */
  observation: string
  /** What we infer. Never presented as fact. */
  interpretation: string
  /** What a teammate should consider doing. */
  action: string
}

export interface ComplaintTest {
  signalId: string
  /** Quoted from the original report, with its link and date. */
  originallyReported: string
  /** What we ran with Olostep, if anything. */
  ourTest: string | null
  observedResult: string | null
  outcome: ComplaintTestOutcome
  limitations: string[]
}

// ---------- Proof pages ----------

export interface ProofPage {
  token: string
  opportunityId: string
  status: 'draft' | 'approved' | 'revoked'
  approvedBy: string | null
  approvedAt: string | null
  revokedAt: string | null
  createdAt: string
  content: {
    company: string
    useCase: string
    evidence: string[]
    sampleWork: string
    preview: Array<Record<string, string | number | null>>
    validation: CheckResult[]
    sourceUrls: string[]
    executedAt: string
    downloads: { json: string; csv: string }
    reproducibleCode: { curl: string; node: string }
    cta: { label: string; url: string }
    /** Present for illustrative customer-site samples; must be shown prominently. */
    illustrativeNotice?: string
    agentDemo?: import('../lib/agent/answer.ts').AgentDemo | null
  }
}

// ---------- Queue and metrics ----------

export interface QueueEntry {
  prospect: Prospect
  status: 'pending' | 'done' | 'skipped' | 'error'
  opportunityId: string | null
  note: string | null
}

export interface QueueMetrics {
  discovered: number
  unique: number
  duplicatesRemoved: number
  researched: number
  proofAttempted: number
  proofVerified: number
  proofPartial: number
  proofFailed: number
  skipped: number
  qualified: number
  outreachDrafts: number
  recipeCounts: Record<RecipeId, number>
  credits: CreditSummary
  /** null when costs are incomplete or there are no verified proofs. */
  creditsPerVerifiedProof: number | null
  creditsPerQualifiedOpportunity: number | null
  executionMs: number
}

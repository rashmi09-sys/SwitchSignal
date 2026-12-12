// Server-only view models for Proof Lab. Every run is built from the snapshot: prospect proofs from the engine's
// opportunity records, recipe validations from the Phase 2A captures. Nothing is invented here.
import type { AgentDemo } from '../../src/lib/agent/answer.ts'
import type { CheckResult, IllustrativeSample, Opportunity, RowIssue } from '../../src/types/index.ts'
import type { RowsColumn } from '@/components/domain/rows-table'
import { snapshot } from './snapshot'
import { benchmarkEntries, followUpEntries, RECIPE_LABEL, runById, STATE_LABEL, labelForUseCase } from './data'

export interface ProofStep {
  label: string
  detail: string
  status: 'done' | 'stopped' | 'skipped'
}

export interface ProofRunVM {
  id: string
  group: 'Prospect proofs' | 'Recipe validations'
  title: string
  prospect: string | null
  prospectDomain: string | null
  recipe: string
  recipeLabel: string
  useCase: string
  input: string
  status: string
  outcomeLabel: string
  outcomeTone: 'ok' | 'warn' | 'bad' | 'neutral'
  outcomeNote: string
  relevance: string | null
  summary: string
  rows: Array<Record<string, unknown>>
  rowsTotal: number
  candidates: number
  columns: RowsColumn[]
  expandKey?: string
  checks: CheckResult[]
  dropped: RowIssue[]
  droppedTitles: Record<number, string>
  sources: Array<{ url: string; capturedAt?: string; statusCode?: number | null }>
  steps: ProofStep[]
  credits: { value: number | null; note: string }
  illustrative: IllustrativeSample | null
  demo: AgentDemo | null
  proofPageToken: string | null
  provenance: string[]
  capturedAt: string
}

const COLUMNS: Record<string, { columns: RowsColumn[]; expandKey?: string }> = {
  knowledge: {
    columns: [
      { key: 'title', label: 'Title / section', className: 'min-w-[200px]' },
      { key: 'category', label: 'Topic', kind: 'badge' },
      { key: 'excerpt', label: 'Verbatim excerpt', kind: 'long', className: 'min-w-[300px]' },
      { key: 'sourceUrl', label: 'Source', kind: 'url' },
    ],
    expandKey: 'content',
  },
  jobs: {
    columns: [
      { key: 'title', label: 'Role', className: 'min-w-[220px]' },
      { key: 'location', label: 'Location' },
      { key: 'department', label: 'Department' },
      { key: 'employmentType', label: 'Type' },
      { key: 'remote', label: 'Workplace' },
      { key: 'jobUrl', label: 'Listing', kind: 'url' },
    ],
  },
  pricing: {
    columns: [
      { key: 'product', label: 'Product', className: 'min-w-[240px]' },
      { key: 'displayedPrice', label: 'Price' },
      { key: 'availability', label: 'Availability' },
      { key: 'productUrl', label: 'Product page', kind: 'url' },
    ],
  },
}

function outcome(o: Opportunity): Pick<ProofRunVM, 'outcomeLabel' | 'outcomeTone' | 'outcomeNote'> {
  if (o.state === 'READY_FOR_REVIEW') return { outcomeLabel: 'Verified · ready for review', outcomeTone: 'ok', outcomeNote: 'Proof verified and relevant. Drafts written; a person decides.' }
  if (o.rejection?.reason === 'weak_business_relevance') return { outcomeLabel: 'Verified · not pitched', outcomeTone: 'warn', outcomeNote: o.rejection.explanation }
  if (o.state === 'PARTIAL') return { outcomeLabel: 'Partial · not pitched', outcomeTone: 'warn', outcomeNote: o.rejection?.explanation ?? o.proof?.summary ?? '' }
  return { outcomeLabel: STATE_LABEL[o.state] ?? o.state, outcomeTone: o.state === 'REJECTED' ? 'bad' : 'neutral', outcomeNote: o.rejection?.explanation ?? '' }
}

function stepsFor(o: Opportunity): ProofStep[] {
  const p = o.proof
  const maps = p?.requests.filter((r) => r.path.includes('maps')).length ?? 0
  const scrapes = p?.requests.filter((r) => r.path.includes('scrapes')).length ?? 0
  const steps: ProofStep[] = [
    { label: 'Read the prospect’s homepage', detail: `${o.prospect.website}. ${o.research?.evidence.length ?? 0} phrases kept as evidence.`, status: 'done' },
    { label: 'Judge business relevance', detail: o.assessment?.businessRelevance.why ?? '—', status: 'done' },
    { label: 'Select a proof', detail: o.selection?.rationale ?? 'No proof selected', status: o.selection?.recipe ? 'done' : 'stopped' },
  ]
  if (p) {
    if (p.illustrative) steps.push({ label: 'Use an illustrative customer site', detail: `${p.illustrative.website} (${p.illustrative.vertical}). Not contacted; no relationship implied.`, status: 'done' })
    steps.push({ label: 'Collect pages with Olostep', detail: `${maps} site map${maps === 1 ? '' : 's'}, ${scrapes} page scrape${scrapes === 1 ? '' : 's'}.`, status: 'done' })
    steps.push({ label: 'Extract records', detail: `${p.rows.length + p.droppedRows.length} candidate records.`, status: 'done' })
    steps.push({ label: 'Verify every record against its source', detail: `${p.rows.length} kept, ${p.droppedRows.length} rejected. ${p.checks.filter((c) => c.passed).length} of ${p.checks.length} checks passed.`, status: 'done' })
    if (p.agentDemo) steps.push({ label: 'Test as a calling agent would use it', detail: `${p.agentDemo.answers.filter((a) => a.answered).length} of ${p.agentDemo.answers.length} caller questions answered with sources; the unsupported question was ${p.agentDemo.unsupported.answered ? 'answered (a failure)' : 'declined'}.`, status: 'done' })
    steps.push({
      label: 'Outreach gate',
      detail: o.outreach?.eligible ? `Passed. ${o.outreach.drafts.length} drafts written for human review. Nothing sent.` : (o.outreach?.reason ?? o.rejection?.explanation ?? 'Blocked.'),
      status: o.outreach?.eligible ? 'done' : 'stopped',
    })
  } else {
    steps.push({ label: 'Collect pages with Olostep', detail: o.rejection?.explanation ?? 'Not run.', status: 'skipped' })
  }
  return steps
}

function fromOpportunity(id: string, title: string, o: Opportunity, credits: ProofRunVM['credits'], capturedAt: string): ProofRunVM {
  const p = o.proof!
  const cols = COLUMNS[p.recipe]!
  const candidates = p.rows.length + p.droppedRows.length
  return {
    id,
    group: 'Prospect proofs',
    title,
    prospect: o.prospect.name,
    prospectDomain: o.prospect.domain,
    recipe: p.recipe,
    recipeLabel: RECIPE_LABEL[p.recipe] ?? p.recipe,
    useCase: labelForUseCase(o),
    input: p.illustrative ? `${p.illustrative.website} (illustrative ${p.illustrative.vertical} website)` : (o.selection?.targets.join(', ') ?? o.prospect.website),
    status: p.status,
    ...outcome(o),
    relevance: o.assessment?.businessRelevance.level ?? null,
    summary: p.summary,
    rows: p.rows as unknown as Array<Record<string, unknown>>,
    rowsTotal: p.rows.length,
    candidates,
    columns: cols.columns,
    expandKey: cols.expandKey,
    checks: p.checks,
    dropped: p.droppedRows,
    droppedTitles: {},
    sources: p.sources.map((s) => ({ url: s.url, capturedAt: s.capturedAt, statusCode: s.statusCode })),
    steps: stepsFor(o),
    credits,
    illustrative: p.illustrative ?? null,
    demo: p.agentDemo ?? null,
    proofPageToken: o.proofPageToken,
    provenance: [],
    capturedAt,
  }
}

export function proofRuns(): ProofRunVM[] {
  const out: ProofRunVM[] = []
  const cs = followUpEntries()[0]
  if (cs) out.push(fromOpportunity('rezora-customer-site', 'Rezora IO · customer-site knowledge', cs.opportunity, { value: snapshot.credits.phase2d.totals.actual, note: `Dashboard-confirmed: ${snapshot.credits.phase2d.dashboard.before.toLocaleString('en-US')} → ${snapshot.credits.phase2d.dashboard.after.toLocaleString('en-US')}. Estimate was ${snapshot.credits.phase2d.totals.estimated}.` }, runById(cs.runId)!.capturedAt))
  out.push(fromOpportunity('rezora-own-docs', 'Rezora IO · own docs (re-judged)', snapshot.ownDocs.opportunity, { value: null, note: 'Captured in shared Phase 2B batches; not attributable. Kept to show a proof that works but does not matter.' }, runById('benchmark')!.capturedAt))
  for (const e of benchmarkEntries().filter((x) => x.opportunity.proof)) {
    out.push(fromOpportunity(`benchmark-${e.opportunity.prospect.domain}`, `${e.opportunity.prospect.name} · own site`, e.opportunity, { value: null, note: 'Captured in shared Phase 2B batches; not attributable to one company.' }, runById('benchmark')!.capturedAt))
  }
  for (const r of snapshot.recipeRuns) {
    const cols = COLUMNS[r.recipe]!
    const statusTone = r.status === 'VERIFIED' ? 'ok' : r.status === 'FAILED' ? 'bad' : 'warn'
    out.push({
      id: r.id,
      group: 'Recipe validations',
      title: r.title,
      prospect: null,
      prospectDomain: null,
      recipe: r.recipe,
      recipeLabel: RECIPE_LABEL[r.recipe] ?? r.recipe,
      useCase: r.id === 'books-toscrape' ? 'Parser test only (never a prospect)' : 'Recipe validation on a real public page',
      input: r.sources.join(', '),
      status: r.status,
      outcomeLabel: r.status === 'VERIFIED' ? 'Verified' : r.status,
      outcomeTone: statusTone,
      outcomeNote: r.note,
      relevance: null,
      summary: r.summary,
      rows: r.rows,
      rowsTotal: r.rowsTotal,
      candidates: r.candidates,
      columns: cols.columns,
      expandKey: cols.expandKey,
      checks: r.checks,
      dropped: r.dropped,
      droppedTitles: {},
      sources: r.sources.map((url) => ({ url })),
      steps: [
        { label: 'Capture the page with Olostep', detail: `${r.requests} request${r.requests === 1 ? '' : 's'} on 12 Dec 2026 (Phase 2A).`, status: 'done' },
        { label: 'Extract records', detail: `${r.candidates} candidate records.`, status: 'done' },
        { label: 'Verify every record against its source', detail: `${r.rowsTotal} kept${r.rowsTotal < r.candidates ? ` (sample capped at ${r.rowsTotal})` : ''}, ${r.dropped.length} rejected.`, status: 'done' },
      ],
      credits: { value: r.requests, note: 'Phase 2A billed 1 credit per request (dashboard: 24 credits for 24 requests).' },
      illustrative: null,
      demo: null,
      proofPageToken: null,
      provenance: r.provenance,
      capturedAt: '2026-12-12T08:25:00.000Z',
    })
  }
  return out
}

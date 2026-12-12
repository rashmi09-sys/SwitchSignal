import { Check, CircleDashed, ExternalLink, X } from 'lucide-react'
import type { CheckResult, Opportunity, RowIssue } from '../../../src/types/index.ts'
import { IntentBadge, RelevanceBadge, TechnicalBadge } from '@/components/ui/status'
import { cn, formatDateTime, pathOf } from '@/lib/utils'

const CHECK_LABEL: Record<string, string> = {
  sources_captured: 'Sources captured',
  min_rows: 'Enough verified records',
  verbatim_excerpts: 'Text copied word for word',
  no_boilerplate: 'No repeated site chrome',
  no_personal_contacts: 'No personal contact details',
  stale_pages_excluded: 'Outdated pages excluded',
  agent_demo: 'Caller demonstration',
  snapshot_only: 'Point-in-time snapshot',
  field_association: 'Fields found in their own listing',
  no_inferred_fields: 'Nothing inferred',
  price_association: 'Price found in exactly one card',
  all_fields_match_card: 'Link and stock match the same card',
}

export function ChecksList({ checks }: { checks: CheckResult[] }) {
  return (
    <ul className="divide-y divide-line">
      {checks.map((c) => (
        <li key={c.id} className="flex items-start gap-2.5 px-4 py-2.5">
          <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full', c.passed ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad')}>
            {c.passed ? <Check className="size-3" strokeWidth={2.5} /> : <X className="size-3" strokeWidth={2.5} />}
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-ink">{CHECK_LABEL[c.id] ?? c.id.replace(/_/g, ' ')}</p>
            <p className="text-xs leading-relaxed text-muted">{c.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

const DROP_LABEL: Record<string, string> = {
  stale: 'Outdated',
  boilerplate: 'Repeated site text',
  fabricated_field: 'Did not match source',
  fabricated_excerpt: 'Not verbatim',
  duplicate: 'Duplicate',
  personal_data: 'Personal data',
  missing_field: 'Missing field',
  short_excerpt: 'Too short',
  source: 'No source',
}

export function DroppedList({ dropped, rowTitle }: { dropped: RowIssue[]; rowTitle?: (row: number) => string | null }) {
  if (!dropped.length) return <p className="px-4 py-5 text-center text-[13px] text-muted">No records were rejected.</p>
  return (
    <ul className="divide-y divide-line">
      {dropped.map((d, i) => (
        <li key={i} className="flex items-start gap-3 px-4 py-2.5">
          <span className="mt-0.5 shrink-0 rounded border border-warn-line bg-warn-soft px-1.5 text-2xs font-medium leading-4 text-warn">{DROP_LABEL[d.check] ?? d.check}</span>
          <div className="min-w-0 text-xs leading-relaxed">
            {rowTitle?.(d.row) && <p className="font-medium text-ink-2">{rowTitle(d.row)}</p>}
            <p className="text-muted">{d.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function SourcesList({ sources }: { sources: Array<{ url: string; capturedAt?: string; statusCode?: number | null }> }) {
  return (
    <ul className="divide-y divide-line">
      {sources.map((s) => (
        <li key={s.url} className="flex items-center justify-between gap-3 px-4 py-2">
          <a href={s.url} target="_blank" rel="noreferrer noopener" className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-ink-2 hover:text-accent">
            <span className="truncate">{pathOf(s.url)}</span>
            <ExternalLink className="size-3 shrink-0 text-faint" />
          </a>
          <span className="shrink-0 text-2xs text-faint">
            {s.statusCode ? `HTTP ${s.statusCode} · ` : ''}
            {s.capturedAt ? formatDateTime(s.capturedAt) : ''}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** The three answers, side by side. Deliberately no combined score. */
export function AssessmentPanels({ o }: { o: Opportunity }) {
  const a = o.assessment
  if (!a)
    return (
      <p className="flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-[13px] text-muted">
        <CircleDashed className="size-4" /> No assessment recorded for this run.
      </p>
    )
  const rel = a.businessRelevance
  const panels = [
    {
      q: 'Technical proof',
      sub: 'Did the extraction work?',
      badge: <TechnicalBadge status={a.technicalProof.status} />,
      body: (
        <>
          <p>{a.technicalProof.summary}</p>
          {o.proof && <p className="mt-1.5 text-xs text-muted">{o.proof.checks.filter((c) => c.passed).length} of {o.proof.checks.length} checks passed · {o.proof.droppedRows.length} records rejected</p>}
        </>
      ),
    },
    {
      q: 'Business relevance',
      sub: 'Why would this matter to them?',
      badge: <RelevanceBadge level={rel.level} />,
      body: (
        <>
          <p>{rel.why}</p>
          {rel.chosen?.needs && <p className="mt-1.5 text-xs text-warn">Waiting for: {rel.chosen.needs}</p>}
          {rel.evidence.length > 0 && (
            <p className="mt-1.5 text-xs text-muted">
              From their site: {rel.evidence.slice(0, 3).map((e) => `“${e}”`).join(', ')}
            </p>
          )}
        </>
      ),
    },
    {
      q: 'Buying intent',
      sub: 'Any evidence they want to buy?',
      badge: <IntentBadge level={a.buyingIntent.level} />,
      body: (
        <>
          <p>{a.buyingIntent.note}</p>
          <p className="mt-1.5 text-xs text-muted">A working proof is not evidence of demand. This stays separate.</p>
        </>
      ),
    },
  ]
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {panels.map((p) => (
        <section key={p.q} className="rounded-lg border border-line bg-surface p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold text-ink">{p.q}</h3>
              <p className="text-xs text-muted">{p.sub}</p>
            </div>
            {p.badge}
          </div>
          <div className="mt-3 text-[13px] leading-relaxed text-ink-2">{p.body}</div>
        </section>
      ))}
    </div>
  )
}

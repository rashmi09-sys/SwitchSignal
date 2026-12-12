import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Eye, FlaskConical, Globe, Send, TriangleAlert } from 'lucide-react'
import { snapshot } from '@/lib/snapshot'
import { entryForDomain, runById, runsForDomain, STATE_LABEL, labelForUseCase } from '@/lib/data'
import { Panel, PanelHeader, KeyValue } from '@/components/ui/panel'
import { Badge } from '@/components/ui/badge'
import { StateBadge, CheckBadge } from '@/components/ui/status'
import { ButtonLink } from '@/components/ui/button'
import { EmptyState, Notice } from '@/components/ui/states'
import { AssessmentPanels, ChecksList, DroppedList, SourcesList } from '@/components/domain/proof-parts'
import { RowsTable } from '@/components/domain/rows-table'
import { WorkspaceTabs } from '@/components/domain/workspace-tabs'
import { cn, formatDateTime } from '@/lib/utils'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const e = entryForDomain(decodeURIComponent(id))
  return { title: e?.opportunity.prospect.name ?? 'Prospect' }
}

const PLAIN: Array<[keyof NonNullable<import('../../../../../src/types/index.ts').Opportunity['explanation']>, string]> = [
  ['whyThisCompany', 'Who they are'],
  ['whyThisProblem', 'Why this proof'],
  ['whatWeProved', 'What we proved'],
  ['whyNow', 'Why now'],
  ['whatIsUncertain', 'What we do not know'],
  ['nextStep', 'Next step'],
]

export default async function WorkspacePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ run?: string }> }) {
  const { id } = await params
  const { run } = await searchParams
  const domain = decodeURIComponent(id)
  const entry = entryForDomain(domain, run)
  if (!entry) notFound()
  const o = entry.opportunity
  const runs = runsForDomain(domain)
  const info = runById(entry.runId)!
  const company = snapshot.companies[domain]
  const proof = o.proof
  const isCustomerSite = !!proof?.illustrative
  const demo = proof?.agentDemo
  // The engine's explanation embeds a raw JSON example here; say it in words instead.
  const proved = !proof
    ? 'Nothing yet: no proof was run, so nothing was spent on one.'
    : proof.status === 'VERIFIED'
      ? `${proof.summary}.${demo ? ` A test calling agent answered ${demo.answers.filter((a) => a.answered).length} of ${demo.answers.length} caller questions from this data alone, quoting the source each time, and declined a question the website does not answer.` : ''}`
      : `${proof.summary}. ${o.rejection?.explanation ?? ''}`.trim()

  const overview = (
    <div className="space-y-4">
      {proof?.illustrative && <Notice tone="warn" icon={TriangleAlert} title="Illustrative sample">{proof.illustrative.notice}</Notice>}
      {o.explanation ? (
        <Panel>
          <PanelHeader title="In plain language" description="What happened and what to do, without the jargon." />
          <dl className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2">
            {PLAIN.map(([k, label]) => (
              <div key={k} className="min-w-0 bg-surface px-4 py-3">
                <dt className="text-xs font-medium text-muted">{label}</dt>
                <dd className="mt-1 break-words text-[13px] leading-relaxed text-ink-2">{k === 'whatWeProved' ? proved : o.explanation![k]}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      ) : (
        <EmptyState title="No explanation recorded for this run" />
      )}
    </div>
  )

  const evidence = (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel>
        <PanelHeader title="From their website" description={o.research ? `Copied from ${o.research.homepageUrl}` : undefined} icon={<Globe className="size-3.5 text-muted" />} />
        {o.research?.evidence.length ? (
          <ul className="divide-y divide-line">
            {o.research.evidence.map((e) => (
              <li key={e} className="px-4 py-2.5 text-[13px] leading-relaxed text-ink-2">&ldquo;{e}&rdquo;</li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-5 text-[13px] text-muted">No supporting phrases were found on the homepage.</p>
        )}
      </Panel>
      <Panel>
        <PanelHeader title="Proof options considered" description="Ranked by how much each would matter to this company." />
        {o.assessment?.businessRelevance.chosen ? (
          <ul className="divide-y divide-line">
            {[o.assessment.businessRelevance.chosen, ...o.assessment.businessRelevance.alternatives].map((p, i) => (
              <li key={`${p.target}-${i}`} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium text-ink">{p.target.replace(/_/g, ' ')}</span>
                  <Badge tone={p.relevance === 'strong' ? 'ok' : p.relevance === 'moderate' ? 'accent' : 'warn'}>{p.relevance}</Badge>
                  {i === 0 && <Badge tone="outline">chosen</Badge>}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{p.rationale}</p>
                {p.needs && <p className="mt-1 text-xs text-warn">Needs: {p.needs}</p>}
                {p.targets.length > 0 && <p className="mt-1 truncate font-mono text-2xs text-faint">{p.targets.join('  ·  ')}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-5 text-[13px] text-muted">No proof would matter to this company, so none was run and nothing was spent.</p>
        )}
      </Panel>
    </div>
  )

  const proofTab = proof ? (
    <div className="space-y-4">
      <Panel>
        <PanelHeader
          title={`${proof.rows.length} verified records`}
          description={proof.summary}
          actions={<ButtonLink href={`/proof-lab?run=${isCustomerSite ? 'rezora-customer-site' : 'benchmark-' + domain}`} size="sm"><FlaskConical className="size-3.5" />Open in Proof Lab</ButtonLink>}
        />
        <RowsTable
          rows={proof.rows as unknown as Array<Record<string, unknown>>}
          expandKey="content"
          columns={[
            { key: 'title', label: 'Section', className: 'min-w-[200px]' },
            { key: 'category', label: 'Topic', kind: 'badge' },
            { key: 'excerpt', label: 'Excerpt', kind: 'long', className: 'min-w-[280px]' },
            { key: 'sourceUrl', label: 'Source', kind: 'url' },
          ]}
        />
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Validation checks" />
          <ChecksList checks={proof.checks} />
        </Panel>
        <Panel>
          <PanelHeader title="Rejected records" description={`${proof.droppedRows.length} not used`} />
          <DroppedList dropped={proof.droppedRows} />
        </Panel>
      </div>
      <Panel>
        <PanelHeader title="Sources" />
        <SourcesList sources={proof.sources} />
      </Panel>
    </div>
  ) : (
    <Panel>
      <EmptyState icon={FlaskConical} title="No proof was run for this run">
        {o.rejection?.explanation ?? 'The run stopped before a proof.'}
      </EmptyState>
    </Panel>
  )

  const outreach = o.outreach?.eligible ? (
    <div className="space-y-3">
      <Notice tone="neutral">Drafts only. Nothing is ever sent from SwitchSignal. Review, edit and revalidate them in Outreach.</Notice>
      {o.outreach.drafts.map((d) => (
        <Panel key={d.channel}>
          <PanelHeader title={d.channel.replace(/_/g, ' ')} description={d.subject ?? undefined} actions={<span className="flex gap-1">{d.validation.every((v) => v.passed) ? <CheckBadge passed /> : <CheckBadge passed={false} />}</span>} />
          <p className="whitespace-pre-line px-4 py-3 text-[13px] leading-relaxed text-ink-2">{d.body}</p>
        </Panel>
      ))}
      <ButtonLink href={`/outreach?prospect=${domain}`} variant="primary"><Send className="size-3.5" />Review in Outreach</ButtonLink>
    </div>
  ) : (
    <Panel>
      <EmptyState icon={Send} title="Outreach is blocked">
        {o.outreach?.reason ?? o.rejection?.explanation ?? 'No verified proof, so no pitch.'}
      </EmptyState>
    </Panel>
  )

  const history = (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel>
        <PanelHeader title="Timeline" description="State changes recorded by the engine" />
        <ol className="relative px-4 py-3">
          {o.history.map((h, i) => (
            <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
              <span className={cn('relative z-10 mt-1 size-2.5 shrink-0 rounded-full border-2 border-surface', h.state === 'REJECTED' || h.state === 'ERROR' ? 'bg-bad' : h.state === 'READY_FOR_REVIEW' || h.state === 'VERIFIED' ? 'bg-ok' : h.state === 'PARTIAL' || h.state === 'RECIPE_SELECTED' ? 'bg-warn' : 'bg-line-strong')} />
              {i < o.history.length - 1 && <span className="absolute left-[4.5px] top-3.5 h-full w-px bg-line" aria-hidden="true" />}
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-ink">{STATE_LABEL[h.state] ?? h.state}</p>
                <p className="text-xs leading-relaxed text-muted">{h.note}</p>
              </div>
            </li>
          ))}
        </ol>
      </Panel>
      <Panel>
        <PanelHeader title="Olostep operations" description={info.kind === 'benchmark' ? 'Replayed from the Phase 2B capture' : 'Replayed from the Phase 2D capture'} />
        {(proof?.requests.length ?? 0) > 0 ? (
          <ul className="divide-y divide-line">
            <li className="flex items-center justify-between gap-3 px-4 py-2 text-[13px]">
              <code className="font-mono text-xs text-ink-2">POST /v1/scrapes</code>
              <span className="truncate text-xs text-muted">{o.prospect.website} (homepage research)</span>
            </li>
            {proof!.requests.map((r, i) => {
              const b = (r.body ?? {}) as { url?: string; url_to_scrape?: string }
              return (
                <li key={i} className="flex items-center justify-between gap-3 px-4 py-2 text-[13px]">
                  <code className="font-mono text-xs text-ink-2">{r.method} {r.path}</code>
                  <span className="truncate text-xs text-muted">{b.url_to_scrape ?? b.url}</span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="px-4 py-3 text-[13px] text-muted">Only the homepage was read ({o.prospect.website}). No proof requests were made.</p>
        )}
        <p className="border-t border-line px-4 py-2.5 text-xs text-muted">
          {isCustomerSite ? `Dashboard-confirmed cost of this run: ${snapshot.credits.phase2d.totals.actual} credits (estimate was ${snapshot.credits.phase2d.totals.estimated}).` : 'Cost: captured in shared Phase 2B batches (86 credits for the whole phase); not attributable to this company.'}
        </p>
      </Panel>
    </div>
  )

  return (
    <div className="mx-auto max-w-[1240px] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-[-0.015em] text-ink">{o.prospect.name}</h1>
            <StateBadge state={o.state} />
          </div>
          <p className="mt-1 max-w-2xl text-[13.5px] text-muted">{company?.oneLiner ?? o.research?.description}</p>
          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            <KeyValue label="Website"><a href={o.prospect.website} target="_blank" rel="noreferrer noopener" className="text-ink hover:text-accent">{domain}</a></KeyValue>
            <KeyValue label="Industry">AI assistant (YC{company?.batch ? `, ${company.batch}` : ''})</KeyValue>
            <KeyValue label="Use case">{labelForUseCase(o)}</KeyValue>
            <KeyValue label="Last run">{formatDateTime(info.capturedAt)}</KeyValue>
          </dl>
        </div>
        <div className="flex flex-wrap gap-2">
          {o.proofPageToken && <ButtonLink href={`/preview/${o.proofPageToken}`}><Eye className="size-3.5" />Preview proof page</ButtonLink>}
          {o.outreach?.eligible && <ButtonLink href={`/outreach?prospect=${domain}`} variant="primary"><Send className="size-3.5" />Review outreach</ButtonLink>}
        </div>
      </div>

      {runs.length > 1 && (
        <nav aria-label="Research runs" className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface p-1.5">
          <span className="px-1.5 text-xs text-muted">Runs</span>
          {runs.map((r) => {
            const ri = runById(r.runId)!
            const active = r.runId === entry.runId
            return (
              <Link key={r.runId} href={`/prospects/${domain}?run=${r.runId}`} aria-current={active ? 'true' : undefined} className={cn('inline-flex h-7 items-center gap-2 rounded-md px-2.5 text-xs font-medium transition-colors', active ? 'bg-ink text-white' : 'text-ink-2 hover:bg-subtle')}>
                {ri.label}
                <span className={cn('font-normal', active ? 'text-white/70' : 'text-faint')}>{STATE_LABEL[r.opportunity.state]}</span>
              </Link>
            )
          })}
          <span className="ml-auto hidden px-1.5 text-xs text-faint md:inline">{info.description}</span>
        </nav>
      )}

      <AssessmentPanels o={o} />

      <Suspense>
        <WorkspaceTabs
          tabs={[
            { value: 'overview', label: 'Overview', content: overview },
            { value: 'evidence', label: 'Evidence', count: o.research?.evidence.length ?? 0, content: evidence },
            { value: 'proof', label: 'Proof', count: proof?.rows.length ?? 0, content: proofTab },
            { value: 'outreach', label: 'Outreach', count: o.outreach?.drafts.length ?? 0, content: outreach },
            { value: 'history', label: 'Execution history', count: o.history.length, content: history },
          ]}
        />
      </Suspense>
    </div>
  )
}

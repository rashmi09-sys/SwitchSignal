import Link from 'next/link'
import type { Metadata } from 'next'
import { Briefcase, CheckCircle2, CircleSlash, Eye, FileText, PhoneCall, Tags, TriangleAlert } from 'lucide-react'
import { proofRuns } from '@/lib/proof-runs'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { Badge } from '@/components/ui/badge'
import { RelevanceBadge } from '@/components/ui/status'
import { ButtonLink } from '@/components/ui/button'
import { Notice } from '@/components/ui/states'
import { ChecksList, DroppedList, SourcesList } from '@/components/domain/proof-parts'
import { RowsTable } from '@/components/domain/rows-table'
import { CallerDemo } from '@/components/domain/caller-demo'
import { cn, formatDateTime } from '@/lib/utils'

export const metadata: Metadata = { title: 'Proof Lab' }

const RECIPES = [
  { id: 'knowledge', icon: FileText, title: 'Structured website knowledge', for: 'AI agents, assistants, knowledge and search products', makes: 'Source-linked knowledge records from a website: one per section a person could ask about.', checks: 'Every line copied word for word; repeated site text, personal contacts and outdated pages removed.' },
  { id: 'jobs', icon: Briefcase, title: 'Job listing extraction', for: 'recruiting platforms and job boards', makes: 'Open roles from public Greenhouse and Lever boards.', checks: 'Title and location found inside the listing they link to; workplace type and salary only when stated.' },
  { id: 'pricing', icon: Tags, title: 'Product pricing intelligence', for: 'e-commerce and price-intelligence tools', makes: 'A dated snapshot of products and prices from a public catalog.', checks: 'Each price, link and stock status found in exactly one product card; ranges and conflicts rejected.' },
]

export default async function ProofLabPage({ searchParams }: { searchParams: Promise<{ run?: string }> }) {
  const { run } = await searchParams
  const runs = proofRuns()
  const r = runs.find((x) => x.id === run) ?? runs[0]!
  const groups = ['Prospect proofs', 'Recipe validations'] as const
  const tone = { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad', neutral: 'text-ink' }[r.outcomeTone]

  return (
    <div className="mx-auto max-w-[1320px] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <h1 className="text-xl font-semibold tracking-[-0.015em] text-ink">Proof Lab</h1>
          <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
            See the work before the pitch. Each proof is real output from Olostep, checked record by record against its source. Rejected records stay visible with their reasons.
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {RECIPES.map((rc) => {
          const n = runs.filter((x) => x.recipe === rc.id)
          const Icon = rc.icon
          return (
            <section key={rc.id} className="rounded-lg border border-line bg-surface p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-md bg-subtle text-ink-2"><Icon className="size-3.5" /></span>
                <h2 className="text-[13px] font-semibold text-ink">{rc.title}</h2>
              </div>
              <p className="mt-2 text-xs text-muted">For {rc.for}.</p>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{rc.makes}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted"><span className="font-medium text-ink-2">Verification: </span>{rc.checks}</p>
              <p className="mt-3 border-t border-line pt-2 text-xs text-muted">
                {n.length} run{n.length === 1 ? '' : 's'} · {n.filter((x) => x.status === 'VERIFIED').length} verified
              </p>
            </section>
          )
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <nav aria-label="Proof runs" className="space-y-4 lg:sticky lg:top-16 lg:self-start">
          {groups.map((g) => (
            <div key={g}>
              <p className="mb-1.5 px-1 text-2xs font-medium uppercase tracking-[0.06em] text-faint">{g}</p>
              <ul className="space-y-1">
                {runs.filter((x) => x.group === g).map((x) => (
                  <li key={x.id}>
                    <Link
                      href={`/proof-lab?run=${x.id}`}
                      scroll={false}
                      aria-current={x.id === r.id ? 'page' : undefined}
                      className={cn('block rounded-md border px-2.5 py-2 transition-colors', x.id === r.id ? 'border-line-strong bg-surface shadow-[0_1px_2px_rgba(22,21,26,0.05)]' : 'border-transparent hover:bg-subtle')}
                    >
                      <span className="flex items-center gap-2">
                        <span className={cn('size-1.5 shrink-0 rounded-full', x.outcomeTone === 'ok' ? 'bg-ok' : x.outcomeTone === 'warn' ? 'bg-warn' : x.outcomeTone === 'bad' ? 'bg-bad' : 'bg-faint')} aria-hidden="true" />
                        <span className="truncate text-[13px] font-medium text-ink">{x.title}</span>
                      </span>
                      <span className="mt-0.5 block truncate pl-3.5 text-xs text-muted">{x.recipeLabel} · {x.rowsTotal} records</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <article className="min-w-0 space-y-5" aria-label={r.title}>
          <header className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted">{r.group === 'Prospect proofs' ? 'Prospect proof' : 'Recipe validation'} · captured {formatDateTime(r.capturedAt)}</p>
                <h2 className="mt-0.5 text-lg font-semibold tracking-[-0.01em] text-ink">{r.title}</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {r.prospectDomain && <ButtonLink href={`/prospects/${r.prospectDomain}${r.id === 'rezora-customer-site' ? '' : r.id === 'rezora-own-docs' ? '' : '?run=benchmark'}`} size="sm">Open workspace</ButtonLink>}
                {r.proofPageToken && <ButtonLink href={`/preview/${r.proofPageToken}`} size="sm" variant="primary"><Eye className="size-3.5" />Preview proof page</ButtonLink>}
              </div>
            </div>
            <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
              {[
                ['Prospect', r.prospect ?? '—'],
                ['Business use case', r.useCase],
                ['Selected recipe', r.recipeLabel],
                ['Input source', r.input],
              ].map(([k, v]) => (
                <div key={k} className="min-w-0 bg-surface px-3.5 py-2.5">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="mt-0.5 break-words text-[13px] text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </header>

          {r.illustrative && <Notice tone="warn" icon={TriangleAlert} title="Illustrative customer website">{r.illustrative.notice}</Notice>}
          {r.provenance.filter(Boolean).map((p) => (
            <Notice key={p} tone="neutral" title="About this capture">{p}</Notice>
          ))}

          <Panel>
            <div className="grid divide-y divide-line sm:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))] sm:divide-x sm:divide-y-0">
              <div className="px-4 py-3">
                <p className="text-xs text-muted">Final outcome</p>
                <p className={cn('mt-0.5 flex items-center gap-1.5 text-[15px] font-semibold', tone)}>
                  {r.outcomeTone === 'ok' ? <CheckCircle2 className="size-4" /> : <CircleSlash className="size-4" />}
                  {r.outcomeLabel}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{r.outcomeNote}</p>
                {r.relevance && <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">Business relevance <RelevanceBadge level={r.relevance} /></p>}
              </div>
              <div className="px-4 py-3">
                <p className="text-xs text-muted">Verified records</p>
                <p className="mt-0.5 text-lg font-semibold tabular text-ink">{r.rowsTotal}</p>
                <p className="text-xs text-muted">of {r.candidates} extracted</p>
              </div>
              <div className="px-4 py-3">
                <p className="text-xs text-muted">Rejected records</p>
                <p className="mt-0.5 text-lg font-semibold tabular text-ink">{r.dropped.length}</p>
                <p className="text-xs text-muted">{r.checks.filter((c) => c.passed).length} of {r.checks.length} checks passed</p>
              </div>
              <div className="px-4 py-3">
                <p className="text-xs text-muted">Credits consumed</p>
                <p className="mt-0.5 text-lg font-semibold tabular text-ink">{r.credits.value ?? '—'}</p>
                <p className="text-xs leading-snug text-muted">{r.credits.note}</p>
              </div>
            </div>
          </Panel>

          {r.demo && (
            <Panel>
              <PanelHeader
                title="Caller demonstration"
                description={`What a calling agent could answer from this data alone. ${r.demo.answers.filter((a) => a.answered).length} of ${r.demo.answers.length} answered with sources; the unsupported question is declined.`}
                icon={<PhoneCall className="size-3.5 text-muted" />}
                actions={<Badge tone={r.demo.passed ? 'ok' : 'bad'}>{r.demo.passed ? 'Demo check passed' : 'Demo check failed'}</Badge>}
              />
              <div className="p-4">
                <CallerDemo answers={r.demo.answers} unsupported={r.demo.unsupported} run={r.id} />
              </div>
            </Panel>
          )}

          <Panel>
            <PanelHeader title="Execution steps" description="As recorded by the engine for this run" />
            <ol className="divide-y divide-line">
              {r.steps.map((s, i) => (
                <li key={i} className="flex gap-3 px-4 py-2.5">
                  <span className={cn('mt-px grid size-5 shrink-0 place-items-center rounded-full text-2xs font-semibold tabular', s.status === 'done' ? 'bg-ok-soft text-ok' : s.status === 'stopped' ? 'bg-warn-soft text-warn' : 'bg-subtle text-faint')}>{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-ink">{s.label}</p>
                    <p className="text-xs leading-relaxed text-muted">{s.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel>
            <PanelHeader title="Extracted data" description={r.summary} />
            <RowsTable rows={r.rows} columns={r.columns} expandKey={r.expandKey} limit={12} />
          </Panel>

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel>
              <PanelHeader title="Validation checks" />
              <ChecksList checks={r.checks} />
            </Panel>
            <Panel>
              <PanelHeader title="Rejected records" description={r.dropped.length ? 'Not used, with the reason' : undefined} />
              <DroppedList dropped={r.dropped} />
            </Panel>
          </div>

          <Panel>
            <PanelHeader title="Sources" description={`${r.sources.length} page${r.sources.length === 1 ? '' : 's'}`} />
            <SourcesList sources={r.sources} />
          </Panel>
        </article>
      </div>
    </div>
  )
}

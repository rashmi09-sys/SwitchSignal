import { OlostepLink } from '@/components/analytics/olostep-link'
import { TrackOnMount } from '@/components/analytics/site-analytics'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Briefcase, Eye, FileText, Tags, TriangleAlert } from 'lucide-react'
import { proofRuns } from '@/lib/proof-runs'
import { PageHeader, Panel, PanelHeader } from '@/components/ui/panel'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { Notice } from '@/components/ui/states'
import { ChecksList, DroppedList, SourcesList } from '@/components/domain/proof-parts'
import { RowsTable } from '@/components/domain/rows-table'
import { CallerTest } from '@/components/switchboard/caller-test'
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

  const answered = r.demo ? r.demo.answers.filter((x) => x.answered).length : 0
  const declined = r.demo ? [...r.demo.answers, r.demo.unsupported].filter((x) => !x.answered).length : 0
  const passed = r.checks.filter((c) => c.passed).length
  const dl = r.proofPageToken ? { json: `/api/preview/${r.proofPageToken}/data?format=json`, csv: `/api/preview/${r.proofPageToken}/data?format=csv` } : null
  const stats: Array<[string, string]> = [
    [String(r.rowsTotal), 'verified sections'],
    [String(r.dropped.length), 'set aside, with reasons'],
    ...(r.demo ? ([[String(answered), 'caller questions answered'], [String(declined), 'declined, no guessing']] as Array<[string, string]>) : ([[`${passed}/${r.checks.length}`, 'checks passed']] as Array<[string, string]>)),
    [r.credits.value === null || r.credits.value === undefined ? '—' : String(r.credits.value), 'credits (recorded)'],
  ]
  const flow: Array<{ k: string; title: string; lines: string[] }> = [
    { k: 'Input', title: r.prospect ?? r.title, lines: [r.input, `${r.sources.length} public page${r.sources.length === 1 ? '' : 's'}`] },
    { k: 'Work performed', title: r.recipeLabel, lines: [`${r.steps.filter((x) => x.status === 'done').length} steps run through Olostep and the engine`, r.useCase] },
    { k: 'Output', title: `${r.rowsTotal} verified of ${r.candidates} extracted`, lines: [r.summary] },
    { k: 'Verification', title: `${passed} of ${r.checks.length} checks passed`, lines: [r.outcomeLabel, r.outcomeNote] },
  ]

  return (
    <div className="space-y-7">
      <TrackOnMount event="Demo started" props={{ panel: 'proof-lab' }} />
      <PageHeader
        eyebrow="Proof Lab"
        title="See what we built for them."
        actions={r.proofPageToken ? <ButtonLink href={`/preview/${r.proofPageToken}`} variant="lime"><Eye className="size-3.5" />Preview proof page</ButtonLink> : undefined}
      />

      <nav aria-label="Proof runs" className="space-y-2">
        {groups.map((g) => (
          <div key={g} className="flex flex-wrap items-center gap-2">
            <span className="w-36 shrink-0 font-mono text-[11.5px] uppercase tracking-[0.1em] text-faint">{g}</span>
            {runs.filter((x) => x.group === g).map((x) => (
              <Link
                key={x.id}
                href={`/proof-lab?run=${x.id}`}
                scroll={false}
                aria-current={x.id === r.id ? 'page' : undefined}
                className={cn('inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13.5px] font-medium transition-colors', x.id === r.id ? 'border-forest bg-forest text-white' : 'border-line bg-surface-warm text-ink-2 hover:border-forest/40')}
              >
                <span className={cn('size-2 shrink-0 rounded-full', x.outcomeTone === 'ok' ? 'bg-ok' : x.outcomeTone === 'warn' ? 'bg-partial' : x.outcomeTone === 'bad' ? 'bg-bad' : 'bg-skip', x.id === r.id && x.outcomeTone === 'ok' && 'bg-lime')} aria-hidden="true" />
                {x.title}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <article className="min-w-0 space-y-6" aria-label={r.title}>
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[12px] text-muted">{r.group === 'Prospect proofs' ? 'Prospect proof' : 'Recipe validation'} · captured {formatDateTime(r.capturedAt)}</p>
            <h2 className="mt-1 font-display text-[26px] font-bold tracking-[-0.03em] text-ink">{r.title}</h2>
          </div>
          {r.prospectDomain && <ButtonLink href={`/prospects/${r.prospectDomain}${r.id === 'rezora-customer-site' || r.id === 'rezora-own-docs' ? '' : '?run=benchmark'}`} size="sm">Open workspace</ButtonLink>}
        </header>


        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-forest/15 sm:grid-cols-3 lg:grid-cols-5" data-testid="proof-stats">
          {stats.map(([v, l]) => (
            <div key={l} className="bg-forest px-5 py-4">
              <dd className="font-display text-[30px] font-bold tabular tracking-[-0.03em] text-lime">{v}</dd>
              <dt className="text-[13px] text-white/70">{l}</dt>
            </div>
          ))}
        </dl>

        <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label="How this proof was made" data-testid="proof-flow">
          {flow.map((f, i) => (
            <li key={f.k} className={cn('relative min-w-0 rounded-2xl border p-4', i === 3 ? (r.outcomeTone === 'ok' ? 'border-ok-line bg-ok-soft' : r.outcomeTone === 'bad' ? 'border-bad-line bg-bad-soft' : 'border-warn-line bg-warn-soft') : 'border-line bg-surface-warm')}>
              <p className="font-mono text-[11.5px] uppercase tracking-[0.12em] text-muted">{String(i + 1).padStart(2, '0')} · {f.k}</p>
              <p className="mt-2 font-display text-[17px] font-bold leading-snug tracking-[-0.02em] text-ink">{f.title}</p>
              {f.lines.filter(Boolean).map((l) => <p key={l} className="mt-1 text-[13px] leading-relaxed text-ink-2">{l}</p>)}
              {i < 3 && <span aria-hidden="true" className="absolute -right-2.5 top-1/2 z-10 hidden size-5 -translate-y-1/2 place-items-center rounded-full bg-forest text-[11px] text-lime xl:grid">→</span>}
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap gap-2" aria-label="Dataset actions">
          <ButtonLink href="#dataset" size="sm">View dataset</ButtonLink>
          <ButtonLink href="#dataset" size="sm">Search records</ButtonLink>
          {dl && <a href={dl.csv} download className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-surface-warm px-3.5 text-[13.5px] font-medium text-ink hover:bg-subtle">CSV</a>}
          {dl && <a href={dl.json} download className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-surface-warm px-3.5 text-[13.5px] font-medium text-ink hover:bg-subtle">JSON</a>}
          <ButtonLink href="#sources" size="sm">Sources</ButtonLink>
          <ButtonLink href="#checks" size="sm">Verification rules</ButtonLink>
          {r.proofPageToken && <ButtonLink href={`/preview/${r.proofPageToken}#run-it-yourself`} size="sm">Reproduce with Olostep</ButtonLink>}
          <OlostepLink to="signup" from="proof-lab" className="inline-flex h-8 items-center gap-1 px-1.5 text-[13.5px] font-semibold text-[#115795] hover:underline">Try this with Olostep ↗</OlostepLink>
        </div>

          {r.illustrative && <Notice tone="warn" icon={TriangleAlert} title="Illustrative customer website">{r.illustrative.notice}</Notice>}
          {r.provenance.filter(Boolean).map((p) => (
            <Notice key={p} tone="neutral" title="About this capture">{p}</Notice>
          ))}


          {r.demo && (
            <section className="overflow-hidden rounded-2xl border border-line bg-surface-warm" aria-label="Caller demonstration">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-6 py-3">
                <p className="font-display text-[18px] font-bold tracking-[-0.02em] text-ink">Can this voice agent answer a customer&rsquo;s question?</p>
                <Badge tone={r.demo.passed ? 'ok' : 'bad'}>{r.demo.passed ? 'Demo check passed' : 'Demo check failed'}</Badge>
              </div>
              <CallerTest answers={r.demo.answers} unsupported={r.demo.unsupported} run={r.id} notice={r.illustrative?.notice ?? null} />
            </section>
          )}

          <details className="group overflow-hidden rounded-2xl border border-line bg-white">
            <summary className="cursor-pointer bg-surface-warm px-5 py-3.5 font-display text-[17px] font-bold tracking-[-0.02em] text-ink">Execution history · {r.steps.length} steps</summary>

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
          </details>

          <Panel id="dataset">
            <PanelHeader title="Extracted data" description={r.summary} />
            <RowsTable rows={r.rows} columns={r.columns} expandKey={r.expandKey} limit={12} />
          </Panel>

          <details id="checks" className="group overflow-hidden rounded-2xl border border-line bg-white">
            <summary className="cursor-pointer bg-surface-warm px-5 py-3.5 font-display text-[17px] font-bold tracking-[-0.02em] text-ink">Verification · {r.checks.filter((c) => c.passed).length}/{r.checks.length} checks · {r.dropped.length} removed</summary>
            <div className="p-4">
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
            </div>
          </details>

          <details id="sources" className="group overflow-hidden rounded-2xl border border-line bg-white">
            <summary className="cursor-pointer bg-surface-warm px-5 py-3.5 font-display text-[17px] font-bold tracking-[-0.02em] text-ink">Sources · {r.sources.length} page{r.sources.length === 1 ? '' : 's'}</summary>
            <div className="p-4">
          <Panel id="sources-panel">
            <PanelHeader title="Sources" description={`${r.sources.length} page${r.sources.length === 1 ? '' : 's'}`} />
            <SourcesList sources={r.sources} />
          </Panel>
            </div>
          </details>
        <section aria-label="Recipes" className="space-y-3 border-t border-line pt-6">
          <h2 className="font-display text-[20px] font-bold tracking-[-0.025em] text-ink">Proof recipes</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {RECIPES.map((rc) => {
              const n = runs.filter((x) => x.recipe === rc.id)
              const Icon = rc.icon
              return (
                <section key={rc.id} className="rounded-2xl border border-line bg-surface p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid size-7 place-items-center rounded-full bg-lime-soft text-forest"><Icon className="size-3.5" /></span>
                    <h3 className="text-[14px] font-semibold text-ink">{rc.title}</h3>
                  </div>
                  <p className="mt-2 text-[13px] text-muted">For {rc.for}.</p>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">{rc.makes}</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted"><span className="font-medium text-ink-2">Verification: </span>{rc.checks}</p>
                  <p className="mt-3 border-t border-line pt-2 font-mono text-[12px] text-muted">
                    {n.length} run{n.length === 1 ? '' : 's'} · {n.filter((x) => x.status === 'VERIFIED').length} verified
                  </p>
                </section>
              )
            })}
          </div>
        </section>
      </article>
    </div>
  )
}

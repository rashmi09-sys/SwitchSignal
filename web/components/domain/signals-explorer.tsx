'use client'

import { useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ExternalLink, Search, SearchX } from 'lucide-react'
import type { CompetitorSignalView } from '../../../src/lib/api/contracts.ts'
import { Badge } from '@/components/ui/badge'
import { SortableTh } from '@/components/ui/sortable-th'
import { Sheet } from '@/components/ui/sheet'
import { EmptyState } from '@/components/ui/states'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn, formatDate } from '@/lib/utils'


export interface ScreenedIssue {
  url: string
  title: string
  number: number
  updatedAt: string | null
  examined: boolean
  reason: string | null
  competitor: string
}

export interface Staged {
  stage: string
  stageLabel: string
  summary: string
  categories: string[]
  layer: string
  reason: string
  next: string | null
  research: { read: boolean; companyNote: string; affectedUrls: string[]; cost: string | null; switching: string | null; fix: string | null } | null
}
type Row = CompetitorSignalView & { competitor: string; repo: string; staged: Staged }

const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'research', label: 'Research needed', test: (r: Row) => r.staged.stage === 'research_needed' },
  { id: 'testable', label: 'Has a page to test', test: (r: Row) => (r.staged.research?.affectedUrls.length ?? 0) > 0 },
  { id: 'opportunity', label: 'Opportunity', test: (r: Row) => r.staged.stage === 'opportunity' || r.staged.stage === 'outreach_ready' },
  { id: 'dismissed', label: 'Dismissed', test: (r: Row) => r.staged.stage === 'dismissed' },
] as const

type SortKey = 'competitor' | 'date' | 'category'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line py-3.5 first:pt-0 last:border-0">
      <h3 className="mb-1.5 font-mono text-[11.5px] uppercase tracking-[0.12em] text-forest">{title}</h3>
      <div className="text-[13px] leading-relaxed text-ink-2">{children}</div>
    </section>
  )
}

export function SignalsExplorer({ signals, screened, searches }: { signals: Row[]; screened: ScreenedIssue[]; searches: Array<{ repo: string; competitor: string; query: string; listUrl: string; listed: number; totalMatching: number | null }> }) {
  const router = useRouter()
  const params = useSearchParams()
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'date', dir: -1 })
  const [screenQ, setScreenQ] = useState('')
  const openUrl = params.get('signal')
  const open = signals.find((s) => s.issue.url === openUrl) ?? null

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.id, signals.filter((r) => f.test(r)).length])), [signals])
  const rows = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter)!
    const needle = q.trim().toLowerCase()
    return signals
      .filter((r) => f.test(r))
      .filter((r) => !needle || `${r.issue.title} ${r.competitor} ${r.repo} ${r.issue.number} ${r.staged.summary} ${r.staged.categories.join(' ')}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const v = sort.key === 'competitor' ? a.competitor.localeCompare(b.competitor) : sort.key === 'category' ? a.staged.stage.localeCompare(b.staged.stage) : (a.issue.updatedAt ?? '').localeCompare(b.issue.updatedAt ?? '')
        return v * sort.dir
      })
  }, [signals, filter, q, sort])

  const screenedRows = screened.filter((s) => !s.examined && (!screenQ.trim() || `${s.title} ${s.competitor} ${s.reason}`.toLowerCase().includes(screenQ.trim().toLowerCase())))

  function setOpen(url: string | null) {
    const next = new URLSearchParams(params.toString())
    if (url) next.set('signal', url)
    else next.delete('signal')
    router.replace(`/discover${next.toString() ? `?${next}` : ''}`, { scroll: false })
  }

  return (
    <>
      <Tabs defaultValue="examined">
        <TabsList>
          <TabsTrigger value="examined" count={signals.length}>Examined signals</TabsTrigger>
          <TabsTrigger value="screened" count={screened.filter((s) => !s.examined).length}>Screened out</TabsTrigger>
          <TabsTrigger value="searches" count={searches.length}>Searches</TabsTrigger>
        </TabsList>

        <TabsContent value="examined">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter signals">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  aria-pressed={filter === f.id}
                  className={cn('inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors', filter === f.id ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}
                >
                  {f.label}
                  <span className={cn('tabular', filter === f.id ? 'text-white/70' : 'text-faint')}>{counts[f.id]}</span>
                </button>
              ))}
            </div>
            <label className="relative ml-auto w-full sm:w-64">
              <span className="sr-only">Search signals</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search problems, competitors…" className="h-7 w-full rounded-md border border-line bg-surface pl-8 pr-2 text-[13px] outline-none focus:border-accent" />
            </label>
          </div>

          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[860px] text-[13px]">
              <thead className="border-b border-line bg-subtle/60 text-xs text-muted">
                <tr>
                  <SortableTh k="competitor" sort={sort} onSort={setSort}>Competitor</SortableTh>
                  <th className="px-3 py-2 text-left font-medium">Problem</th>
                  <th className="px-3 py-2 text-left font-medium">Type</th>
                  <SortableTh k="category" sort={sort} onSort={setSort}>Stage</SortableTh>
                  <th className="px-3 py-2 text-left font-medium">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.issue.url} className="cursor-pointer align-top transition-colors hover:bg-subtle/60" onClick={() => setOpen(r.issue.url)}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-ink">{r.competitor}</td>
                    <td className="max-w-[320px] px-3 py-2.5">
                      <button className="line-clamp-2 text-left text-ink hover:text-accent" onClick={(e) => { e.stopPropagation(); setOpen(r.issue.url) }}>
                        {r.staged.summary.replace(/^[^:]+:\s*/, '')}
                      </button>
                    </td>
                    <td className="px-3 py-2.5"><span className="flex flex-wrap gap-1">{r.staged.categories.map((c) => <Badge key={c} tone="outline">{c}</Badge>)}</span></td>
                    <td className="whitespace-nowrap px-3 py-2.5"><Badge tone={r.staged.stage === 'dismissed' ? 'neutral' : 'ok'}>{r.staged.stageLabel}</Badge></td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <a href={r.issue.url} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-mono text-xs text-muted hover:text-accent">
                        {r.repo.split('/')[1]}#{r.issue.number} <ExternalLink className="size-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <EmptyState icon={SearchX} title="No signals match">
                {filter === 'opportunity'
                  ? 'No reporter names a company, so no signal is an opportunity yet. That is the honest result.'
                  : 'Try another filter or clear the search.'}
              </EmptyState>
            )}
          </div>
        </TabsContent>

        <TabsContent value="screened">
          <div className="mb-3 flex items-center gap-2">
            <p className="text-[13px] text-muted">Issues that matched a search but were ruled out from the list alone, before spending a credit on reading them.</p>
            <label className="relative ml-auto w-full max-w-64">
              <span className="sr-only">Search screened issues</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
              <input value={screenQ} onChange={(e) => setScreenQ(e.target.value)} placeholder="Search…" className="h-7 w-full rounded-md border border-line bg-surface pl-8 pr-2 text-[13px] outline-none focus:border-accent" />
            </label>
          </div>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead className="border-b border-line bg-subtle/60 text-xs text-muted">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Competitor</th>
                  <th className="px-3 py-2 text-left font-medium">Issue</th>
                  <th className="px-3 py-2 text-left font-medium">Updated</th>
                  <th className="px-3 py-2 text-left font-medium">Why it was not read</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {screenedRows.map((s) => (
                  <tr key={s.url} className="align-top">
                    <td className="whitespace-nowrap px-3 py-2 text-ink">{s.competitor}</td>
                    <td className="px-3 py-2">
                      <a href={s.url} target="_blank" rel="noreferrer noopener" className="text-ink-2 hover:text-accent">{s.title}</a>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 tabular text-muted">{formatDate(s.updatedAt)}</td>
                    <td className="px-3 py-2 text-xs text-muted">{s.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {screenedRows.length === 0 && <EmptyState icon={SearchX} title="No screened issues match" />}
          </div>
        </TabsContent>

        <TabsContent value="searches">
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead className="border-b border-line bg-subtle/60 text-xs text-muted">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Competitor</th>
                  <th className="px-3 py-2 text-left font-medium">Repository</th>
                  <th className="px-3 py-2 text-left font-medium">Query</th>
                  <th className="px-3 py-2 text-right font-medium">Open issues listed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {searches.map((s) => (
                  <tr key={s.listUrl}>
                    <td className="px-3 py-2 text-ink">{s.competitor}</td>
                    <td className="px-3 py-2 font-mono text-xs text-muted">{s.repo}</td>
                    <td className="px-3 py-2">
                      <a href={s.listUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-ink-2 hover:text-accent">
                        &ldquo;{s.query}&rdquo; <ExternalLink className="size-3" />
                      </a>
                    </td>
                    <td className="px-3 py-2 text-right tabular">{s.listed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open ? open.competitor : ''} description={open ? open.staged.summary : undefined}>
        {open && (
          <div className="space-y-5 text-[14px]">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={open.staged.stage === 'dismissed' ? 'neutral' : 'ok'}>{open.staged.stageLabel}</Badge>
              {open.staged.categories.map((c) => <Badge key={c} tone="outline">{c}</Badge>)}
            </div>
            <Section title="Evidence">
              <ul className="space-y-2">
                <li><b className="text-ink">Complaint:</b> “{open.issue.title}” <span className="text-muted">Untested competitor-reported claim.</span></li>
                <li><b className="text-ink">Company:</b> {open.company.name ?? open.staged.research?.companyNote ?? 'None found.'}</li>
                <li><b className="text-ink">Olostep test:</b> {open.retest?.ran ? open.retest.observed ?? open.retest.outcome : 'Not run.'}</li>
                {open.staged.research?.cost && <li><b className="text-ink">Cost mentioned:</b> {open.staged.research.cost}</li>}
              </ul>
            </Section>
            <Section title="Next">
              {open.staged.next ? (
                <div className="space-y-2">
                  <p className="font-medium text-ink">{open.staged.next}</p>
                  <p className="text-muted">{open.staged.reason}</p>
                  {(open.staged.research?.affectedUrls ?? []).slice(0, 3).map((u) => (
                    <a key={u} href={u} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1 break-all text-[13px] text-forest underline underline-offset-2">{u} <ExternalLink className="size-3 shrink-0" /></a>
                  ))}
                  <button type="button" disabled title="Needs live mode and approval to spend about 1 Olostep credit" className="inline-flex h-8 items-center rounded-md border border-line bg-subtle px-3 text-[13px] text-muted">Run with Olostep · needs live mode</button>
                </div>
              ) : (
                <p className="text-muted">Dismissed: {open.staged.reason}</p>
              )}
            </Section>
            <a href={open.issue.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium text-forest underline underline-offset-2">Original issue {open.repo}#{open.issue.number} <ExternalLink className="size-3" /></a>
            <details className="rounded-lg border border-line px-3 py-2 text-[13px] text-muted">
              <summary className="font-medium text-ink">Evidence details</summary>
              <div className="mt-2 space-y-1.5">
                <p><b>Where:</b> {open.staged.layer}{open.selfHosted ? ' · self-hosted' : ''}</p>
                <p>Opened {formatDate(open.issue.openedAt)} · updated {formatDate(open.issue.updatedAt)} · author anonymized</p>
                {open.linkedFixes.length > 0 && <p>Linked fixes: {open.linkedFixes.map((u) => `#${u.split('/').pop()}`).join(', ')}</p>}
                {open.staged.research && <p>Issue re-read 13 Dec 2026{open.staged.research.read ? '' : ' (not re-read: fetch limit)'}{open.staged.research.fix ? ` · ${open.staged.research.fix}` : ''}{open.staged.research.switching ? ` · ${open.staged.research.switching}` : ''}</p>}
                <p><b>First-pass decision:</b> {open.decision === 'QUALIFIED' ? 'Qualified' : 'Rejected'}. {open.reasons.join(' ')}</p>
                {open.retest && open.retest.limitations.length > 0 && <p>{open.retest.limitations.join(' ')}</p>}
              </div>
            </details>
          </div>
        )}
      </Sheet>
    </>
  )
}

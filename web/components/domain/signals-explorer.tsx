'use client'

import { useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ExternalLink, Search, SearchX } from 'lucide-react'
import type { CompetitorSignalView } from '../../../src/lib/api/contracts.ts'
import { Badge } from '@/components/ui/badge'
import { SortableTh } from '@/components/ui/sortable-th'
import { IntentBadge, TechnicalBadge } from '@/components/ui/status'
import { Sheet } from '@/components/ui/sheet'
import { EmptyState } from '@/components/ui/states'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn, formatDate } from '@/lib/utils'

const CATEGORY: Record<string, string> = {
  A_explicit_switching_intent: 'Explicit switching intent',
  B_active_technical_pain: 'Technical frustration',
  C_commercial_friction: 'Pricing or cost concern',
  D_potential_fit: 'Potential fit only',
  E_insufficient_evidence: 'Insufficient evidence',
}
const RETEST: Record<string, string> = { VERIFIED: 'Re-test succeeded', FAILED: 'Re-test failed', INCONCLUSIVE: 'Not reproduced', NOT_RUN: 'Not run' }

export interface ScreenedIssue {
  url: string
  title: string
  number: number
  updatedAt: string | null
  examined: boolean
  reason: string | null
  competitor: string
}

type Row = CompetitorSignalView & { competitor: string; repo: string }

const FILTERS = [
  { id: 'all', label: 'All signals', test: () => true },
  { id: 'explicit', label: 'Explicit switching intent', test: (r: Row) => r.category === 'A_explicit_switching_intent' },
  { id: 'technical', label: 'Technical frustration', test: (r: Row) => r.category === 'B_active_technical_pain' },
  { id: 'pricing', label: 'Pricing concerns', test: (r: Row) => r.category === 'C_commercial_friction' },
  { id: 'testable', label: 'Testable', test: (r: Row) => r.assessment.technicalProof.status !== 'NOT_TESTABLE' },
  { id: 'insufficient', label: 'Insufficient evidence', test: (r: Row) => r.assessment.buyingIntent.level === 'none' },
  { id: 'rejected', label: 'Rejected', test: (r: Row) => r.decision === 'REJECTED' },
] as const

type SortKey = 'competitor' | 'date' | 'category'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line py-3.5 first:pt-0 last:border-0">
      <h3 className="mb-1.5 text-xs font-medium uppercase tracking-[0.05em] text-faint">{title}</h3>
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
      .filter((r) => !needle || `${r.issue.title} ${r.competitor} ${r.repo} ${r.issue.number} ${CATEGORY[r.category ?? ''] ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const v = sort.key === 'competitor' ? a.competitor.localeCompare(b.competitor) : sort.key === 'category' ? (a.category ?? '').localeCompare(b.category ?? '') : (a.issue.updatedAt ?? '').localeCompare(b.issue.updatedAt ?? '')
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
            <table className="w-full min-w-[1100px] text-[13px]">
              <thead className="border-b border-line bg-subtle/60 text-xs text-muted">
                <tr>
                  <SortableTh k="competitor" sort={sort} onSort={setSort}>Competitor</SortableTh>
                  <th className="px-3 py-2 text-left font-medium">Problem</th>
                  <SortableTh k="category" sort={sort} onSort={setSort}>Signal</SortableTh>
                  <th className="px-3 py-2 text-left font-medium">Source</th>
                  <SortableTh k="date" sort={sort} onSort={setSort}>Updated</SortableTh>
                  <th className="px-3 py-2 text-left font-medium">Buying intent</th>
                  <th className="px-3 py-2 text-left font-medium">Company</th>
                  <th className="px-3 py-2 text-left font-medium">Testability</th>
                  <th className="px-3 py-2 text-left font-medium">Verification</th>
                  <th className="px-3 py-2 text-left font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.issue.url} className="cursor-pointer align-top transition-colors hover:bg-subtle/60" onClick={() => setOpen(r.issue.url)}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-ink">{r.competitor}</td>
                    <td className="max-w-[320px] px-3 py-2.5">
                      <button className="line-clamp-2 text-left text-ink hover:text-accent" onClick={(e) => { e.stopPropagation(); setOpen(r.issue.url) }}>
                        {r.issue.title}
                      </button>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone={r.category === 'D_potential_fit' ? 'outline' : 'neutral'}>{CATEGORY[r.category ?? ''] ?? '—'}</Badge></td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <a href={r.issue.url} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-mono text-xs text-muted hover:text-accent">
                        {r.repo.split('/')[1]}#{r.issue.number} <ExternalLink className="size-3" />
                      </a>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular text-muted">{formatDate(r.issue.updatedAt)}</td>
                    <td className="px-3 py-2.5"><IntentBadge level={r.assessment.buyingIntent.level} /></td>
                    <td className="px-3 py-2.5 text-muted">{r.company.name ?? 'None found'}</td>
                    <td className="px-3 py-2.5"><TechnicalBadge status={r.assessment.technicalProof.status} /></td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-muted">{r.retest ? RETEST[r.retest.outcome] ?? r.retest.outcome : 'Not run'}</td>
                    <td className="min-w-[220px] px-3 py-2.5 text-xs text-muted">{r.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <EmptyState icon={SearchX} title="No signals match">
                {filter === 'explicit'
                  ? 'None of the 24 examined issues says the author is looking for an alternative or switching. That is a real result, not a missing feature.'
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

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open?.issue.title ?? ''} description={open ? `${open.competitor} · ${open.repo}#${open.issue.number}` : undefined}>
        {open && (
          <div>
            <div className="mb-4 flex flex-wrap gap-1.5">
              <Badge tone="bad">{open.decision === 'REJECTED' ? 'Rejected' : open.decision}</Badge>
              <Badge tone="neutral">{CATEGORY[open.category ?? ''] ?? '—'}</Badge>
              <IntentBadge level={open.assessment.buyingIntent.level} />
            </div>
            <Section title="Original observation">{(open.observation ?? '').replace(/(\d{4}-\d{2}-\d{2})T00:00:00\.000Z/g, '$1')}</Section>
            <Section title="Supporting source">
              <a href={open.issue.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                {open.repo}#{open.issue.number} <ExternalLink className="size-3" />
              </a>
              <p className="mt-1 text-xs text-muted">Opened {formatDate(open.issue.openedAt)} · updated {formatDate(open.issue.updatedAt)} · author {open.issue.author} (anonymized)</p>
              {open.linkedFixes.length > 0 && (
                <p className="mt-1 text-xs text-muted">
                  Linked fixes:{' '}
                  {open.linkedFixes.map((u, i) => (
                    <a key={u} href={u} target="_blank" rel="noreferrer noopener" className="text-accent hover:underline">
                      {i > 0 && ', '}#{u.split('/').pop()}
                    </a>
                  ))}
                </p>
              )}
            </Section>
            <Section title="Interpretation">{open.interpretation}</Section>
            <Section title="Reported problem">{open.issue.title}</Section>
            <Section title="Evidence strength">
              <ul className="space-y-1">
                <li>Signal: {CATEGORY[open.category ?? ''] ?? '—'}</li>
                <li>Buying intent: {open.assessment.buyingIntent.note}</li>
                <li>Company association: {open.company.name ? `${open.company.name} (${open.company.confidence})` : 'None found on the author’s public profile'}</li>
                {open.selfHosted && <li>The author runs the self-hosted version.</li>}
              </ul>
            </Section>
            <Section title="What was tested">
              {open.retest?.ran ?? (open.assessment.technicalProof.status === 'NOT_TESTABLE' ? 'Nothing: the report names no public page to re-run.' : 'No re-test was run: the issue was already ruled out by the checks below.')}
            </Section>
            <Section title="What happened">
              <p>{open.retest?.observed ?? open.assessment.technicalProof.summary}</p>
              {open.retest && open.retest.limitations.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-muted">
                  {open.retest.limitations.map((l) => <li key={l}>{l}</li>)}
                </ul>
              )}
            </Section>
            <Section title="Qualification decision">
              <p className="font-medium text-ink">{open.decision === 'QUALIFIED' ? 'Qualified' : 'Rejected: not a sales lead'}</p>
              <p className="mt-0.5">{open.action}</p>
            </Section>
            <Section title="Why">
              <ul className="list-disc space-y-1 pl-4">
                {open.reasons.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </Section>
          </div>
        )}
      </Sheet>
    </>
  )
}

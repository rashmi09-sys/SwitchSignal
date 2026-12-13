'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Download, FileUp, Inbox, Search, Trash2, Upload, X } from 'lucide-react'
import { toCsv } from '../../../src/lib/csv/csv.ts'
import { Button } from '@/components/ui/button'
import { SortableTh } from '@/components/ui/sortable-th'
import { Badge } from '@/components/ui/badge'
import { IntentBadge, RelevanceBadge, StateBadge, TechnicalBadge } from '@/components/ui/status'
import { Modal } from '@/components/ui/sheet'
import { EmptyState, Notice } from '@/components/ui/states'
import { Tip } from '@/components/ui/tooltip'
import { openNewResearch } from '@/components/shell/new-research'
import { cn, formatDateTime } from '@/lib/utils'
import type { ProspectRow } from '@/lib/data'
import type { ImportRow } from '@/app/api/import/route'

const STATE_FILTERS = [
  { id: 'all', label: 'All', states: null },
  { id: 'ready', label: 'Ready for review', states: ['READY_FOR_REVIEW'] },
  { id: 'waiting', label: 'Waiting for input', states: ['RECIPE_SELECTED'] },
  { id: 'partial', label: 'Partial evidence', states: ['PARTIAL', 'INSUFFICIENT_EVIDENCE'] },
  { id: 'rejected', label: 'Rejected', states: ['REJECTED', 'ERROR'] },
] as const

type SortKey = 'name' | 'state' | 'technical' | 'relevance'
const RANK: Record<string, number> = { READY_FOR_REVIEW: 0, RECIPE_SELECTED: 1, PARTIAL: 2, INSUFFICIENT_EVIDENCE: 3, REJECTED: 4, ERROR: 5, VERIFIED: 0, NOT_RUN: 4, FAILED: 5, strong: 0, moderate: 1, weak: 2, none: 3 }

interface QueuedImport {
  domain: string
  input: string
  addedAt: string
}
const STORE_KEY = 'ss.importQueue'

function loadQueue(): QueuedImport[] {
  try {
    return JSON.parse(window.localStorage.getItem(STORE_KEY) ?? '[]') as QueuedImport[]
  } catch {
    return []
  }
}
function saveQueue(q: QueuedImport[]) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(q))
  } catch {
    /* storage unavailable: the queue lives for this page only */
  }
}

export function ProspectsTable({ rows, liveMode }: { rows: ProspectRow[]; liveMode: boolean }) {
  const params = useSearchParams()
  const initialFilter = STATE_FILTERS.find((f) => f.states?.includes(params.get('state') as never))?.id ?? 'all'
  const [filter, setFilter] = useState<(typeof STATE_FILTERS)[number]['id']>(initialFilter)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'state', dir: 1 })
  const [importOpen, setImportOpen] = useState(params.get('import') === '1')
  const [queue, setQueue] = useState<QueuedImport[]>([])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQueue(loadQueue())
  }, [])

  const visible = useMemo(() => {
    const f = STATE_FILTERS.find((x) => x.id === filter)!
    const needle = q.trim().toLowerCase()
    return rows
      .filter((r) => !f.states || (f.states as readonly string[]).includes(r.state))
      .filter((r) => !needle || `${r.name} ${r.domain} ${r.oneLiner ?? ''} ${r.useCase}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const v =
          sort.key === 'name' ? a.name.localeCompare(b.name) : sort.key === 'state' ? (RANK[a.state] ?? 9) - (RANK[b.state] ?? 9) : sort.key === 'technical' ? (RANK[a.technical] ?? 9) - (RANK[b.technical] ?? 9) : (RANK[a.relevance] ?? 9) - (RANK[b.relevance] ?? 9)
        return v * sort.dir || a.name.localeCompare(b.name)
      })
  }, [rows, filter, q, sort])

  function exportCsv() {
    const data = visible.map((r) => ({
      company: r.name,
      website: r.website,
      industry: r.industry,
      description: r.oneLiner ?? '',
      use_case: r.useCase,
      technical_proof: r.technical,
      business_relevance: r.relevance,
      buying_intent: r.intent,
      status: r.state,
      credits_used: r.credits.value ?? '',
      credits_note: r.credits.note,
      last_researched: r.lastResearched,
      run: r.latestRun,
    }))
    const csv = toCsv(data, Object.keys(data[0] ?? { company: '' }))
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'switchsignal-prospects.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by status">
          {STATE_FILTERS.map((f) => {
            const n = rows.filter((r) => !f.states || (f.states as readonly string[]).includes(r.state)).length
            return (
              <button key={f.id} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className={cn('inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors', filter === f.id ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}>
                {f.label} <span className={cn('tabular', filter === f.id ? 'text-white/70' : 'text-faint')}>{n}</span>
              </button>
            )
          })}
        </div>
        <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <label className="relative flex-1 sm:w-56 sm:flex-none">
            <span className="sr-only">Search prospects</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search companies…" className="h-8 w-full rounded-md border border-line bg-surface pl-8 pr-2 text-[13px] outline-none focus:border-accent" />
          </label>
          <Button onClick={exportCsv} disabled={!visible.length}>
            <Download className="size-3.5" /> Export
          </Button>
          <Button onClick={() => setImportOpen(true)}>
            <Upload className="size-3.5" /> Import
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[1080px] text-[13px]">
          <thead className="sticky top-0 z-10 border-b border-line bg-surface-warm text-[12.5px] text-muted">
            <tr>
              <SortableTh k="name" sort={sort} onSort={setSort}>Company</SortableTh>
              <SortableTh sort={sort} onSort={setSort}>Industry</SortableTh>
              <SortableTh sort={sort} onSort={setSort}>Use case</SortableTh>
              <SortableTh k="technical" sort={sort} onSort={setSort}>Technical proof</SortableTh>
              <SortableTh k="relevance" sort={sort} onSort={setSort}>Business relevance</SortableTh>
              <SortableTh sort={sort} onSort={setSort}>Buying intent</SortableTh>
              <SortableTh k="state" sort={sort} onSort={setSort}>Outreach</SortableTh>
              <SortableTh sort={sort} onSort={setSort} className="text-right">Credits</SortableTh>
              <SortableTh sort={sort} onSort={setSort}>Last researched (IST)</SortableTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((r) => (
              <tr key={r.domain} className="group align-top transition-colors hover:bg-subtle/60">
                <td className="px-3 py-2.5">
                  <Link href={`/prospects/${r.domain}`} className="font-semibold text-ink group-hover:text-forest">{r.name}</Link>
                  <a href={r.website} target="_blank" rel="noreferrer noopener" className="block font-mono text-[12px] text-muted hover:text-forest">{r.domain}</a>
                  {r.latestRun.startsWith('live:') && <span className="mt-1 inline-flex rounded-full bg-lime px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-forest">Live</span>}
                  {r.runs.length > 1 && <p className="mt-0.5 text-2xs text-faint">{r.runs.length} runs, latest shown</p>}
                </td>
                <td className="max-w-[180px] px-3 py-2.5 text-muted">
                  <p className="text-ink-2">{r.industry}</p>
                  {r.oneLiner && <p className="mt-0.5 line-clamp-2 text-xs">{r.oneLiner}</p>}
                </td>
                <td className="max-w-[200px] px-3 py-2.5 text-ink-2">{r.useCase}</td>
                <td className="px-3 py-2.5"><TechnicalBadge status={r.technical} /></td>
                <td className="px-3 py-2.5"><RelevanceBadge level={r.relevance} /></td>
                <td className="px-3 py-2.5"><IntentBadge level={r.intent} /></td>
                <td className="px-3 py-2.5"><StateBadge state={r.state} /><p className="mt-1 whitespace-nowrap text-2xs text-muted">{r.outreach}</p></td>
                <td className="px-3 py-2.5 text-right tabular">
                  <Tip content={r.credits.note}>
                    <span className="cursor-help border-b border-dotted border-line-strong">{r.credits.value ?? '—'}</span>
                  </Tip>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular text-muted">{formatDateTime(r.lastResearched).replace(' IST', '')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && (
          <EmptyState icon={Inbox} title="No prospects match" action={<Button size="sm" onClick={() => { setFilter('all'); setQ('') }}>Clear filters</Button>}>
            Nothing in this view with the current filter and search.
          </EmptyState>
        )}
      </div>

      {queue.length > 0 && (
        <section className="rounded-lg border border-line bg-surface">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <h2 className="text-[13px] font-semibold text-ink">Imported, not researched</h2>
              <p className="text-xs text-muted">Kept in this browser only. {liveMode ? 'Research each one to spend credits.' : 'Live research is off, so these cannot be researched here yet.'}</p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => { setQueue([]); saveQueue([]) }}>
              <Trash2 className="size-3.5" /> Clear all
            </Button>
          </header>
          <ul className="divide-y divide-line">
            {queue.map((x) => (
              <li key={x.domain} className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="min-w-0">
                  <span className="text-[13px] text-ink">{x.domain}</span>
                  <span className="ml-2 text-xs text-faint">added {formatDateTime(x.addedAt)}</span>
                </span>
                <span className="flex shrink-0 gap-1.5">
                  <Button size="xs" onClick={() => openNewResearch(x.domain)}>Research</Button>
                  <Button size="xs" variant="ghost" aria-label={`Remove ${x.domain}`} onClick={() => { const next = queue.filter((y) => y.domain !== x.domain); setQueue(next); saveQueue(next) }}>
                    <X className="size-3.5" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onAdd={(items) => {
          const known = new Set(queue.map((x) => x.domain))
          const next = [...queue, ...items.filter((i) => !known.has(i.domain))]
          setQueue(next)
          saveQueue(next)
        }}
      />
    </div>
  )
}

function ImportDialog({ open, onOpenChange, onAdd }: { open: boolean; onOpenChange: (o: boolean) => void; onAdd: (items: QueuedImport[]) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ rows: ImportRow[]; summary: { total: number; new: number; duplicates: number; alreadyResearched: number; invalid: number } } | null>(null)
  const file = useRef<HTMLInputElement>(null)

  async function check(input = text) {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const res = await fetch('/api/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: input }) })
      const body = await res.json()
      if (!res.ok) setError(body.error ?? 'Could not read the list.')
      else setResult(body)
    } catch {
      setError('The server could not be reached.')
    } finally {
      setBusy(false)
    }
  }

  const STATUS: Record<ImportRow['status'], [string, 'ok' | 'warn' | 'bad' | 'neutral']> = {
    new: ['New', 'ok'],
    duplicate: ['Duplicate', 'warn'],
    already_researched: ['Already researched', 'neutral'],
    invalid: ['Invalid', 'bad'],
  }

  return (
    <Modal open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setResult(null); setError(null) } }} title="Import prospects" description="Paste websites, one per line, or upload a CSV with a domain, website or url column. Rows are checked here; nothing is researched and no credits are used." className="max-w-2xl">
      <div className="space-y-3">
        <label htmlFor="import-text" className="sr-only">Websites</label>
        <textarea id="import-text" value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder={'rezora.io\nhttps://newcompany.com\ndomain\nexample-store.com'} className="w-full rounded-md border border-line-strong bg-surface px-3 py-2 font-mono text-[12.5px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/15" />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!text.trim() || busy} onClick={() => check()}>
            {busy ? 'Checking…' : 'Check list'}
          </Button>
          <input
            ref={file}
            type="file"
            accept=".csv,text/csv,text/plain"
            className="hidden"
            aria-label="CSV file"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              if (f.size > 200_000) {
                setError('File too large (limit 200 KB).')
                return
              }
              const t = await f.text()
              setText(t)
              void check(t)
              e.target.value = ''
            }}
          />
          <Button onClick={() => file.current?.click()}>
            <FileUp className="size-3.5" /> Upload CSV
          </Button>
        </div>
        {error && <Notice tone="bad">{error}</Notice>}
        {result && (
          <div className="space-y-3">
            <p className="text-[13px] text-ink-2">
              {result.summary.total} rows: <strong className="font-medium text-ok">{result.summary.new} new</strong>, {result.summary.duplicates} duplicate, {result.summary.alreadyResearched} already researched, {result.summary.invalid} invalid.
            </p>
            <div className="max-h-64 overflow-y-auto rounded-md border border-line">
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 border-b border-line bg-subtle text-xs text-muted">
                  <tr>
                    <th className="px-3 py-1.5 text-left font-medium">Line</th>
                    <th className="px-3 py-1.5 text-left font-medium">Input</th>
                    <th className="px-3 py-1.5 text-left font-medium">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {result.rows.map((r) => (
                    <tr key={`${r.line}-${r.input}`}>
                      <td className="px-3 py-1.5 tabular text-faint">{r.line}</td>
                      <td className="max-w-[240px] truncate px-3 py-1.5 font-mono text-xs text-ink-2">{r.input || '—'}</td>
                      <td className="px-3 py-1.5">
                        <Badge tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</Badge>
                        <span className="ml-2 text-xs text-muted">{r.reason}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button
              variant="primary"
              disabled={!result.summary.new}
              onClick={() => {
                onAdd(result.rows.filter((r) => r.status === 'new').map((r) => ({ domain: r.domain!, input: r.input, addedAt: new Date().toISOString() })))
                onOpenChange(false)
                setResult(null)
                setText('')
              }}
            >
              Add {result.summary.new} new to the import list
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}

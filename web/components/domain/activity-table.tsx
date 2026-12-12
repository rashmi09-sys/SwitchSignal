'use client'

import { useMemo, useState } from 'react'
import { Search, SearchX } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/states'
import { cn, formatDateTime } from '@/lib/utils'

export interface ActivityRow {
  id: string
  source: 'olostep' | 'engine'
  time: string
  operation: string
  company: string
  endpoint: string
  status: string
  statusTone: 'ok' | 'warn' | 'bad' | 'neutral'
  credits: string
  cache: string
  retries: string
  failure: string
  phase: string
  ref: string
}

export function ActivityTable({ rows }: { rows: ActivityRow[] }) {
  const [source, setSource] = useState<'all' | 'olostep' | 'engine'>('olostep')
  const [phase, setPhase] = useState('all')
  const [q, setQ] = useState('')
  const phases = useMemo(() => ['all', ...new Set(rows.filter((r) => source === 'all' || r.source === source).map((r) => r.phase))], [rows, source])
  const visible = rows.filter((r) => (source === 'all' || r.source === source) && (phase === 'all' || r.phase === phase) && (!q.trim() || `${r.operation} ${r.company} ${r.endpoint} ${r.ref}`.toLowerCase().includes(q.trim().toLowerCase())))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Source">
          {(
            [
              ['olostep', 'Olostep requests'],
              ['engine', 'Engine runs'],
              ['all', 'All'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} onClick={() => { setSource(id); setPhase('all') }} aria-pressed={source === id} className={cn('h-6 rounded px-2.5 text-xs font-medium', source === id ? 'bg-ink text-white' : 'text-ink-2 hover:bg-subtle')}>
              {label}
            </button>
          ))}
        </div>
        <label className="text-xs text-muted">
          <span className="sr-only">Phase</span>
          <select value={phase} onChange={(e) => setPhase(e.target.value)} className="h-7 rounded-md border border-line bg-surface px-2 text-[13px] text-ink-2 outline-none focus:border-accent">
            {phases.map((p) => <option key={p} value={p}>{p === 'all' ? 'All phases' : p}</option>)}
          </select>
        </label>
        <label className="relative ml-auto w-full sm:w-64">
          <span className="sr-only">Search activity</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search IDs, companies, endpoints…" className="h-7 w-full rounded-md border border-line bg-surface pl-8 pr-2 text-[13px] outline-none focus:border-accent" />
        </label>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[1100px] text-[13px]">
          <thead className="border-b border-line bg-subtle/60 text-xs text-muted">
            <tr>
              {['Timestamp (IST)', 'Operation', 'Company', 'Endpoint', 'Status', 'Credits', 'Cache', 'Retries', 'Failure reason'].map((h) => (
                <th key={h} className="whitespace-nowrap px-3 py-2 text-left font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="whitespace-nowrap px-3 py-2 tabular text-muted">{formatDateTime(r.time).replace(' IST', '')}</td>
                <td className="max-w-[340px] px-3 py-2">
                  <p className="text-ink">{r.operation}</p>
                  <p className="font-mono text-2xs text-faint">{r.ref}</p>
                </td>
                <td className="max-w-[200px] px-3 py-2 text-ink-2">{r.company}</td>
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-ink-2">{r.endpoint}</td>
                <td className="px-3 py-2"><Badge tone={r.statusTone}>{r.status}</Badge></td>
                <td className="whitespace-nowrap px-3 py-2 text-muted">{r.credits}</td>
                <td className="px-3 py-2 text-muted">{r.cache}</td>
                <td className="px-3 py-2 text-muted">{r.retries}</td>
                <td className="max-w-[240px] px-3 py-2 text-xs text-muted">{r.failure}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <EmptyState icon={SearchX} title="No activity matches" />}
      </div>
    </div>
  )
}

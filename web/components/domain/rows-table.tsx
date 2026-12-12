'use client'

import { Fragment, useState } from 'react'
import { ChevronRight, ExternalLink } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn, pathOf } from '@/lib/utils'

export interface RowsColumn {
  key: string
  label: string
  kind?: 'text' | 'url' | 'badge' | 'long'
  className?: string
}

/** Extracted records with expandable long fields. Links open the exact source page. */
export function RowsTable({ rows, columns, expandKey, empty = 'No records', limit = 12 }: { rows: Array<Record<string, unknown>>; columns: RowsColumn[]; expandKey?: string; empty?: string; limit?: number }) {
  const [open, setOpen] = useState<number | null>(null)
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? rows : rows.slice(0, limit)
  if (!rows.length) return <p className="px-4 py-6 text-center text-[13px] text-muted">{empty}</p>
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead className="border-b border-line bg-subtle/60 text-xs text-muted">
            <tr>
              {expandKey && <th className="w-8" aria-label="Expand" />}
              {columns.map((c) => (
                <th key={c.key} className={cn('px-3 py-2 text-left font-medium', c.className)}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((r, i) => (
              <Fragment key={i}>
                <tr className={cn('align-top', expandKey && 'cursor-pointer hover:bg-subtle/50')} onClick={() => expandKey && setOpen(open === i ? null : i)}>
                  {expandKey && (
                    <td className="py-2.5 pl-3">
                      <button aria-label={open === i ? 'Collapse record' : 'Expand record'} aria-expanded={open === i} className="grid size-5 place-items-center rounded text-faint hover:bg-sunken hover:text-ink" onClick={(e) => { e.stopPropagation(); setOpen(open === i ? null : i) }}>
                        <ChevronRight className={cn('size-3.5 transition-transform', open === i && 'rotate-90')} />
                      </button>
                    </td>
                  )}
                  {columns.map((c) => {
                    const v = r[c.key]
                    const s = v == null ? '' : String(v)
                    return (
                      <td key={c.key} className={cn('px-3 py-2.5', c.className)}>
                        {c.kind === 'url' && s ? (
                          <a href={s} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} className="inline-flex max-w-[260px] items-center gap-1 truncate text-muted hover:text-accent">
                            <span className="truncate">{pathOf(s)}</span> <ExternalLink className="size-3 shrink-0" />
                          </a>
                        ) : c.kind === 'badge' ? (
                          s ? <Badge tone="neutral">{s.replace(/_/g, ' ')}</Badge> : '—'
                        ) : c.kind === 'long' ? (
                          <span className="line-clamp-2 text-ink-2">{s || '—'}</span>
                        ) : (
                          <span className="text-ink">{s || '—'}</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
                {expandKey && open === i && (
                  <tr className="bg-subtle/40">
                    <td />
                    <td colSpan={columns.length} className="px-3 pb-3 pt-1">
                      <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink-2">{String(r[expandKey] ?? '')}</p>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <button onClick={() => setShowAll((x) => !x)} className="w-full border-t border-line px-4 py-2 text-xs font-medium text-accent hover:bg-subtle">
          {showAll ? 'Show fewer' : `Show all ${rows.length} records`}
        </button>
      )}
    </div>
  )
}

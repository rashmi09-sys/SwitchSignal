'use client'

import { ArrowDown, ArrowUp } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SortState<K extends string> {
  key: K
  dir: 1 | -1
}

/** A table header that sorts its column. Defined once at module level so it keeps its identity between renders. */
export function SortableTh<K extends string>({ k, sort, onSort, children, className }: { k?: K; sort: SortState<K>; onSort: (s: SortState<K>) => void; children: React.ReactNode; className?: string }) {
  return (
    <th className={cn('whitespace-nowrap px-3 py-2 text-left font-medium', className)} aria-sort={k ? (sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none') : undefined}>
      {k ? (
        <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => onSort({ key: k, dir: sort.key === k ? ((-sort.dir) as 1 | -1) : 1 })}>
          {children}
          {sort.key === k && (sort.dir === 1 ? <ArrowUp className="size-3" aria-hidden="true" /> : <ArrowDown className="size-3" aria-hidden="true" />)}
        </button>
      ) : (
        children
      )}
    </th>
  )
}

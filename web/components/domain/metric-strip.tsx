import Link from 'next/link'
import { cn } from '@/lib/utils'

export interface Metric {
  label: string
  value: string | number
  detail?: string
  href?: string
  tone?: 'ok' | 'warn' | 'bad'
}

/** A single strip of numbers with their sources, instead of a grid of large cards. */
export function MetricStrip({ items, className }: { items: Metric[]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-4 xl:grid-cols-7', className)}>
      {items.map((m) => {
        const body = (
          <>
            <dt className="text-xs text-muted">{m.label}</dt>
            <dd className={cn('mt-1 text-xl font-semibold tabular tracking-[-0.02em]', m.tone === 'ok' ? 'text-ok' : m.tone === 'warn' ? 'text-warn' : m.tone === 'bad' ? 'text-bad' : 'text-ink')}>{typeof m.value === 'number' ? m.value.toLocaleString('en-US') : m.value}</dd>
            {m.detail && <dd className="mt-0.5 text-2xs leading-snug text-faint">{m.detail}</dd>}
          </>
        )
        const cls = 'block border-b border-r border-line px-4 py-3 [&:nth-child(2n)]:border-r-0 sm:[&:nth-child(2n)]:border-r sm:[&:nth-child(4n)]:border-r-0 xl:[&:nth-child(4n)]:border-r xl:[&:nth-child(7n)]:border-r-0 xl:border-b-0'
        return m.href ? (
          <Link key={m.label} href={m.href} className={cn(cls, 'transition-colors hover:bg-subtle')}>{body}</Link>
        ) : (
          <div key={m.label} className={cls}>{body}</div>
        )
      })}
    </dl>
  )
}

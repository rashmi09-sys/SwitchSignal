import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'

export function EmptyState({ icon: Icon, title, children, action, className }: { icon?: LucideIcon; title: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-10 text-center', className)}>
      {Icon && (
        <div className="mb-3 grid size-9 place-items-center rounded-md border border-line bg-subtle text-muted">
          <Icon className="size-4" aria-hidden="true" />
        </div>
      )}
      <p className="text-[13px] font-medium text-ink">{title}</p>
      {children && <div className="mt-1 max-w-md text-[13px] leading-relaxed text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Notice({ tone = 'neutral', icon: Icon, title, children, className }: { tone?: 'neutral' | 'warn' | 'bad' | 'ok' | 'accent'; icon?: LucideIcon; title?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  const tones = {
    neutral: 'border-line bg-subtle text-ink-2',
    warn: 'border-warn-line bg-warn-soft text-[#7a4205]',
    bad: 'border-bad-line bg-bad-soft text-[#8a1c13]',
    ok: 'border-ok-line bg-ok-soft text-[#145f30]',
    accent: 'border-accent-line bg-accent-soft text-[#312e81]',
  }
  return (
    <div role="note" className={cn('flex gap-2.5 rounded-md border px-3 py-2.5 text-[13px] leading-relaxed', tones[tone], className)}>
      {Icon && <Icon className="mt-[3px] size-3.5 shrink-0" aria-hidden="true" />}
      <div className="min-w-0">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'opacity-90')}>{children}</div>}
      </div>
    </div>
  )
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-line bg-surface px-1 font-mono text-[10.5px] text-muted">{children}</kbd>
}

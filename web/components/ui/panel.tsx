import { cn } from '@/lib/utils'

export function Panel({ className, children, as: As = 'section', ...rest }: { className?: string; children: React.ReactNode; as?: 'section' | 'div' | 'article' } & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={cn('overflow-hidden rounded-2xl border border-line bg-surface', className)} {...rest}>
      {children}
    </As>
  )
}

export function PanelHeader({ title, description, actions, className, icon }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string; icon?: React.ReactNode }) {
  return (
    <header className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-line bg-surface-warm px-5 py-3.5', className)}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 font-display text-[17px] font-bold tracking-[-0.02em] text-ink">
          {icon}
          {title}
        </h2>
        {description && <p className="mt-0.5 text-[13.5px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

export function PageHeader({ title, description, actions, eyebrow }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        {eyebrow && <div className="mb-2 font-mono text-[12px] uppercase tracking-[0.12em] text-muted">{eyebrow}</div>}
        <h1 className="font-display text-[30px] font-bold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[38px]">{title}</h1>
        {description && <p className="mt-2 text-[15.5px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function KeyValue({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-[13px] text-ink">{children}</dd>
    </div>
  )
}

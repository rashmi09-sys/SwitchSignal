import { cn } from '@/lib/utils'

/** The SwitchSignal mark from the Ice Edition: three slanted signal bars (navy, electric blue, ice). */
export function LogoMark({ className }: { className?: string; onDark?: boolean }) {
  return (
    <svg viewBox="0 0 30 32" className={cn('h-8 w-[30px] shrink-0', className)} aria-hidden="true">
      <g transform="skewX(-22) translate(13 0)">
        <rect x="0" y="6" width="7" height="22" rx="3" fill="#0d3578" />
        <rect x="10" y="1" width="7" height="31" rx="3" fill="#189bff" />
        <rect x="20" y="9" width="7" height="15" rx="3" fill="#73cfff" />
      </g>
    </svg>
  )
}

export function Logo({ collapsed = false, className, onDark = false }: { collapsed?: boolean; className?: string; onDark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {!collapsed && <span className={cn('font-display text-[23px] font-bold tracking-[-0.06em]', onDark ? 'text-white' : 'text-ink')}>SwitchSignal</span>}
    </span>
  )
}

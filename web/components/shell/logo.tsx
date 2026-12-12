import { cn } from '@/lib/utils'

/**
 * The SwitchSignal mark: a signal (two arcs) that only reaches the indigo point once it has passed
 * through a proof gate (the vertical bar). Drawn on a 24px grid.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-6', className)} aria-hidden="true">
      <rect x="0.5" y="0.5" width="23" height="23" rx="5.5" fill="#16151a" />
      <path d="M6.2 15.8a5.6 5.6 0 0 1 0-7.6" fill="none" stroke="#faf9f7" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M9.1 13.4a2.3 2.3 0 0 1 0-2.8" fill="none" stroke="#faf9f7" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12.6 6.5v11" stroke="#faf9f7" strokeOpacity="0.45" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="17.1" cy="12" r="2.3" fill="#818cf8" />
    </svg>
  )
}

export function Logo({ collapsed = false, className }: { collapsed?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark />
      {!collapsed && <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">SwitchSignal</span>}
    </span>
  )
}

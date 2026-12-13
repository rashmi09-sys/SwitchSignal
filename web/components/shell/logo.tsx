import { cn } from '@/lib/utils'

/**
 * The SwitchSignal mark, from the approved Switchboard reference: a tilted lime tile carrying three slanted
 * signal bars, the middle one shorter. Recognisable at 16px; works on forest and on ivory.
 */
export function LogoMark({ className, onDark = true }: { className?: string; onDark?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} aria-hidden="true">
      <g transform="rotate(-8 16 16)">
        <rect x="3" y="3" width="26" height="26" rx="7" fill={onDark ? '#dcfa76' : '#163f36'} />
        <g fill={onDark ? '#163f36' : '#dcfa76'} transform="skewX(-18)">
          <rect x="14.2" y="9" width="3.6" height="14" rx="1" />
          <rect x="19.4" y="11.5" width="3.6" height="9" rx="1" />
          <rect x="24.6" y="9" width="3.6" height="14" rx="1" />
        </g>
      </g>
    </svg>
  )
}

export function Logo({ collapsed = false, className, onDark = true }: { collapsed?: boolean; className?: string; onDark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark onDark={onDark} />
      {!collapsed && <span className={cn('font-display text-[19px] font-bold tracking-[-0.04em]', onDark ? 'text-white' : 'text-forest')}>SwitchSignal</span>}
    </span>
  )
}

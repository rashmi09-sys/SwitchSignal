import { cn } from '@/lib/utils'

export type Tone = 'ok' | 'warn' | 'bad' | 'neutral' | 'accent' | 'outline'

const tones: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok border-ok-line',
  warn: 'bg-warn-soft text-warn border-warn-line',
  bad: 'bg-bad-soft text-bad border-bad-line',
  neutral: 'bg-subtle text-ink-2 border-line',
  accent: 'bg-accent-soft text-accent border-accent-line',
  outline: 'bg-surface text-muted border-line',
}
const dots: Record<Tone, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', neutral: 'bg-faint', accent: 'bg-accent', outline: 'bg-faint' }

export function Badge({ tone = 'neutral', dot = false, className, children, title }: { tone?: Tone; dot?: boolean; className?: string; children: React.ReactNode; title?: string }) {
  return (
    <span title={title} className={cn('inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-[5px] border px-1.5 text-xs font-medium leading-none', tones[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', dots[tone])} aria-hidden="true" />}
      {children}
    </span>
  )
}

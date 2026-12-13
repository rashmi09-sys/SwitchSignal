// The midnight navy banner with the supplied Signal.svg artwork. The waveform is decorative, never data.
import { cn } from '@/lib/utils'

export function SignalArt({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/signal.svg" alt="" aria-hidden="true" className={cn('signal-art pointer-events-none absolute right-0 top-0 h-full w-[60%] select-none [mask-image:linear-gradient(90deg,transparent,#000_24%)] max-[600px]:top-auto max-[600px]:-bottom-3 max-[600px]:h-[110px] max-[600px]:w-[70%] max-[600px]:[mask-image:linear-gradient(transparent,#000_21%)]', className)} />
  )
}

export function SignalHero({ kicker, title, children, aside, className }: { kicker: React.ReactNode; title: React.ReactNode; children?: React.ReactNode; aside?: React.ReactNode; className?: string }) {
  return (
    <section className={cn('relative isolate overflow-hidden rounded-[22px] bg-[linear-gradient(110deg,#06142f_30%,#0c264e_100%)] px-6 py-6 text-white sm:px-9 sm:py-9 max-[600px]:pb-[63px]', className)}>
      <SignalArt className="-z-10" />
      <p className="text-[11px] font-bold uppercase tracking-[2px] text-[#95daff]">{kicker}</p>
      <h1 className="mb-[22px] mt-3 max-w-[60%] font-display text-[30px] font-bold leading-[1.1] tracking-[-0.065em] max-[940px]:max-w-none sm:text-[36px] lg:text-[clamp(32px,3.6vw,60px)]">{title}</h1>
      {children}
      {aside && <div className="mt-5 sm:absolute sm:bottom-6 sm:right-7 sm:mt-0">{aside}</div>}
    </section>
  )
}

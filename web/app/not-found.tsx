import Link from 'next/link'
import { LogoMark } from '@/components/shell/logo'

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-sm text-center">
        <LogoMark className="mx-auto size-8" />
        <h1 className="mt-4 text-lg font-semibold text-ink">Page not found</h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">This link does not exist, or the page has not been shared.</p>
        <Link href="/overview" className="mt-4 inline-block text-[13px] font-medium text-accent hover:underline">Go to SwitchSignal</Link>
      </div>
    </div>
  )
}

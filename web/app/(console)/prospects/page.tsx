import { OlostepLink } from '@/components/analytics/olostep-link'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { GitBranch, Table2 } from 'lucide-react'
import { latestEntries, benchmarkEntries, prospectRows } from '@/lib/data'
import { buildBoard } from '@/lib/board'
import { modeInfo } from '@/lib/mode'
import { ProspectsTable } from '@/components/domain/prospects-table'
import { Switchboard } from '@/components/switchboard/switchboard'
import { ReviewWorkspace } from '@/components/ice/review-workspace'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Prospects' }

const VIEWS = [
  { id: 'table', label: 'Table', icon: Table2, href: '/prospects' },
  { id: 'switchboard', label: 'Switchboard', icon: GitBranch, href: '/prospects?view=switchboard' },
] as const

/** Home workspace: waveform hero, review queue and prospect inspector. Switchboard and the full list are alternate views. */
export default async function ProspectsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams
  const latest = buildBoard('latest', 'Latest result per company', latestEntries())
  const benchmark = buildBoard('benchmark', 'Original benchmark', benchmarkEntries(), latest)
  const mode = view === 'switchboard' ? 'switchboard' : view === 'list' ? 'list' : 'table'
  const toolbar = (
    <div className="inline-flex rounded-[11px] border border-white/15 bg-white/10 p-1" role="group" aria-label="View">
      {VIEWS.map((v) => {
        const on = v.id === mode || (v.id === 'table' && mode === 'list')
        const Icon = v.icon
        return (
          <Link key={v.id} href={v.href} scroll={false} aria-pressed={on} className={cn('inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3.5 text-[13px] font-bold transition-colors', on ? 'bg-white text-[#0c264e]' : 'text-white/80 hover:text-white')}>
            <Icon className="size-4" strokeWidth={1.8} aria-hidden="true" /> {v.label}
          </Link>
        )
      })}
    </div>
  )
  const alt =
    mode === 'switchboard' ? (
      <div className="space-y-3"><Switchboard boards={[latest, benchmark]} embedded /></div>
    ) : mode === 'list' ? (
      <Suspense>
        <ProspectsTable rows={prospectRows()} liveMode={modeInfo().mode === 'live'} />
      </Suspense>
    ) : null
  return (
    <ReviewWorkspace
      latest={latest}
      benchmark={benchmark}
      seller="Olostep"
      view={alt}
      toolbar={toolbar}
      footer={<OlostepLink to="website" from="prospects-footer" className="text-[12px] text-[#64758d] hover:text-ink">Powered by Olostep</OlostepLink>}
    />
  )
}

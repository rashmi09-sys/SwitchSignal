import Link from 'next/link'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { LayoutGrid, Table2 } from 'lucide-react'
import { latestEntries, prospectRows, runById } from '@/lib/data'
import { buildBoard } from '@/lib/board'
import { modeInfo } from '@/lib/mode'
import { PageHeader } from '@/components/ui/panel'
import { ProspectsTable } from '@/components/domain/prospects-table'
import { Switchboard } from '@/components/switchboard/switchboard'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Prospects' }

export default async function ProspectsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams
  const board = view === 'switchboard'
  const rows = prospectRows()
  const bench = runById('benchmark')!
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Prospects"
        title={`${rows.length} companies researched.`}
        description="Each row shows its latest run; earlier runs stay available in the company workspace. The three assessments are kept separate and never added into one score."
        actions={
          <div className="inline-flex rounded-full border border-line bg-surface-warm p-1" role="group" aria-label="View">
            {[
              ['table', 'Table', Table2],
              ['switchboard', 'Switchboard', LayoutGrid],
            ].map(([id, label, Icon]) => {
              const on = (id === 'switchboard') === board
              const I = Icon as typeof Table2
              return (
                <Link key={id as string} href={id === 'table' ? '/prospects' : '/prospects?view=switchboard'} scroll={false} aria-pressed={on} className={cn('inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium', on ? 'bg-forest text-white' : 'text-ink-2 hover:bg-subtle')}>
                  <I className="size-3.5" /> {label as string}
                </Link>
              )
            })}
          </div>
        }
      />
      {board ? (
        <Switchboard boards={[buildBoard('latest', 'Latest result per company', latestEntries())]} embedded />
      ) : (
        <Suspense>
          <ProspectsTable rows={rows} liveMode={modeInfo().mode === 'live'} />
        </Suspense>
      )}
      <p className="max-w-3xl text-xs leading-relaxed text-muted">
        Source: YC company list (yc-oss, tag &ldquo;AI assistant&rdquo;, 172 companies). Selection rule: {bench.selectionRule}. Industry comes from that list. Credits show &ldquo;—&rdquo; where Olostep billed shared batches that cannot be attributed to one company.
      </p>
    </div>
  )
}

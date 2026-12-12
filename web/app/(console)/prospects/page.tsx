import type { Metadata } from 'next'
import { Suspense } from 'react'
import { prospectRows, runById } from '@/lib/data'
import { modeInfo } from '@/lib/mode'
import { PageHeader } from '@/components/ui/panel'
import { ProspectsTable } from '@/components/domain/prospects-table'

export const metadata: Metadata = { title: 'Prospects' }

export default function ProspectsPage() {
  const rows = prospectRows()
  const bench = runById('benchmark')!
  return (
    <div className="mx-auto max-w-[1320px] space-y-5">
      <PageHeader
        title="Prospects"
        description="Companies researched so far. Each row shows its latest run; earlier runs stay available in the company workspace."
      />
      <Suspense>
        <ProspectsTable rows={rows} liveMode={modeInfo().mode === 'live'} />
      </Suspense>
      <p className="max-w-3xl text-xs leading-relaxed text-muted">
        Source: YC company list (yc-oss, tag &ldquo;AI assistant&rdquo;, 172 companies). Selection rule: {bench.selectionRule}. Industry comes from that list. Credits show &ldquo;—&rdquo; where Olostep billed shared batches that cannot be attributed to one company.
      </p>
    </div>
  )
}

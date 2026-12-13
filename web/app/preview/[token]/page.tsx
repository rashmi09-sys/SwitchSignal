import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArrowLeft, Eye } from 'lucide-react'
import { getProofPage } from '@/lib/proof-state'
import { opportunityForToken, rowsForToken } from '@/lib/proof-access'
import { ProofDocument } from '@/components/domain/proof-document'
import { ShareControls } from '@/components/domain/share-controls'
import { formatDateTime } from '@/lib/utils'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Proof preview', robots: { index: false, follow: false } }

/** Operator-only preview of a proof page in any state. Protected by the console password when one is set. */
export default async function PreviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const page = getProofPage(token)
  const e = opportunityForToken(token)
  if (!page || !e) notFound()
  const label = { draft: 'Draft: not public', approved: `Approved by ${page.approvedBy} · ${formatDateTime(page.approvedAt)}`, revoked: `Revoked · ${formatDateTime(page.revokedAt)}` }[page.status]
  return (
    <>
      <div className="sticky top-0 z-30 border-b border-white/10 bg-forest-dark text-white">
        <div className="mx-auto flex w-[92%] max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-[13px]">
          <Link href={`/prospects/${e.opportunity.prospect.domain}`} className="inline-flex items-center gap-1 text-white/70 hover:text-white"><ArrowLeft className="size-3.5" /> Back</Link>
          <span className="inline-flex items-center gap-1.5 font-medium"><Eye className="size-3.5" /> Private preview</span>
          <span className="text-white/70">{label}</span>
          <span className="hidden text-white/50 md:inline">{page.status === 'approved' ? `Public at /proof/${token.slice(0, 6)}…` : 'The public link returns 404 until approved.'}</span>
          <div className="ml-auto"><ShareControls token={token} status={page.status} /></div>
        </div>
      </div>
      <ProofDocument page={page} rows={rowsForToken(token)} sourcePages={e.opportunity.proof!.sources.length} downloads={{ json: `/api/preview/${token}/data?format=json`, csv: `/api/preview/${token}/data?format=csv` }} runKey={e.runId} />
    </>
  )
}

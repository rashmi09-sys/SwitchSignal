import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { publicView } from '../../../../src/lib/proof/page.ts'
import { getProofPage } from '@/lib/proof-state'
import { opportunityForToken, rowsForToken } from '@/lib/proof-access'
import { ProofDocument } from '@/components/domain/proof-document'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params
  const v = publicView(getProofPage(token))
  return { title: v.status === 200 ? `Proof for ${v.page.content.company}` : 'Not found', robots: { index: false, follow: false } }
}

/** Public proof page. Drafts, revoked pages and unknown tokens are all a plain 404. */
export default async function PublicProofPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const v = publicView(getProofPage(token))
  if (v.status !== 200) notFound()
  const e = opportunityForToken(token)!
  return <ProofDocument page={v.page} rows={rowsForToken(token)} sourcePages={e.opportunity.proof!.sources.length} downloads={{ json: `/proof/${token}/data.json`, csv: `/proof/${token}/data.csv` }} runKey={e.runId} />
}

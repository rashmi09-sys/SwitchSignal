import { publicView } from '../../../../../src/lib/proof/page.ts'
import { getProofPage } from '@/lib/proof-state'
import { exportForToken } from '@/lib/proof-access'

export const dynamic = 'force-dynamic'

/** Public download. Served only while the page is approved; otherwise the same 404 as an unknown token. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (publicView(getProofPage(token)).status !== 200) return new Response('Not found', { status: 404 })
  const body = exportForToken(token, 'json')
  if (!body) return new Response('Not found', { status: 404 })
  return new Response(body, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': 'attachment; filename="proof-data.json"',
      'x-robots-tag': 'noindex',
    },
  })
}

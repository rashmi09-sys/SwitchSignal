import { getProofPage } from '@/lib/proof-state'
import { exportForToken } from '@/lib/proof-access'

export const dynamic = 'force-dynamic'

/** Operator download from the private preview, whatever the sharing status. Same sanitized data as the public file. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const format = new URL(req.url).searchParams.get('format') === 'csv' ? 'csv' : 'json'
  if (!getProofPage(token)) return new Response('Not found', { status: 404 })
  const body = exportForToken(token, format)
  if (!body) return new Response('Not found', { status: 404 })
  return new Response(body, {
    headers: {
      'content-type': `${format === 'json' ? 'application/json' : 'text/csv'}; charset=utf-8`,
      'content-disposition': `attachment; filename="proof-data-preview.${format}"`,
      'cache-control': 'no-store',
    },
  })
}

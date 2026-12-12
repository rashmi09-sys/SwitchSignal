import type { SourceCapture } from '../../types/index.ts'
import type { OlostepClient } from '../olostep/client.ts'
import { OlostepError } from '../olostep/errors.ts'

/** Scrape one URL through Olostep and turn it into a timestamped capture. */
export async function scrapeCapture(
  client: OlostepClient,
  url: string,
  formats: Array<'html' | 'markdown'>,
  prospectId: string,
  now: () => Date,
  requests: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }>,
): Promise<SourceCapture> {
  const body = { url_to_scrape: url, formats }
  requests.push({ method: 'POST', path: '/v1/scrapes', body })
  const res = await client.scrape(body, { prospectId })
  return {
    url,
    capturedAt: now().toISOString(),
    via: 'olostep_scrape',
    requestId: res.id ?? null,
    markdown: res.result.markdown_content ?? null,
    html: res.result.html_content ?? null,
    statusCode: res.result.page_metadata?.status_code ?? null,
  }
}

/** Errors that must stop the whole run instead of being recorded as one failed page. */
export function isFatal(e: unknown): boolean {
  return e instanceof OlostepError && ['credits_exhausted', 'halted', 'budget_refused', 'invalid_credentials', 'ambiguous_outcome'].includes(e.errorClass)
}

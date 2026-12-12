// Convert a saved Olostep batch result (from the connected tool) into replay fixtures.
// Usage: node scripts/batch-to-fixtures.ts <batch-result-file> <out-dir> "<provenance>" [--anonymize-github]
// The batch file may be the raw tool output (JSON envelope with a text field) or the batch JSON itself.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface BatchItem {
  url: string
  custom_id?: string
  markdown_content?: string | null
  html_content?: string | null
}

export function readBatch(path: string): { items: BatchItem[] } {
  const t = readFileSync(path, 'utf8')
  try {
    const outer = JSON.parse(t)
    if (Array.isArray(outer) && outer[0]?.text) return JSON.parse(outer[0].text)
    if (outer.items) return outer
  } catch {
    /* fall through to brace slicing */
  }
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))
}

/** Replace GitHub author handles and profile names with stable placeholders before committing. */
export function anonymizeGithub(text: string, handles: Map<string, string>): string {
  let out = text
  for (const [real, alias] of handles) out = out.split(real).join(alias)
  return out
}

export function collectHandles(items: BatchItem[]): Map<string, string> {
  const handles = new Map<string, string>()
  let n = 0
  for (const it of items) {
    const md = it.markdown_content ?? ''
    for (const m of md.matchAll(/\[([A-Za-z0-9-]{2,39})\]\(https:\/\/github\.com\/\1\)\s*\n+\s*opened/g)) {
      if (!handles.has(m[1]!)) handles.set(m[1]!, `author-${String(++n).padStart(2, '0')}`)
    }
    for (const m of md.matchAll(/Filter by author ([A-Za-z0-9-]{2,39}) opened/g)) {
      if (!handles.has(m[1]!)) handles.set(m[1]!, `author-${String(++n).padStart(2, '0')}`)
    }
  }
  return handles
}

if (process.argv[1]?.endsWith('batch-to-fixtures.ts')) {
  const [file, outDir, provenance] = process.argv.slice(2)
  if (!file || !outDir || !provenance) throw new Error('Usage: batch-to-fixtures.ts <file> <out-dir> "<provenance>" [--anonymize-github]')
  const { items } = readBatch(file)
  const handles = process.argv.includes('--anonymize-github') ? collectHandles(items) : new Map<string, string>()
  mkdirSync(outDir, { recursive: true })
  for (const it of items) {
    const md = it.markdown_content ? anonymizeGithub(it.markdown_content, handles) : null
    const html = it.html_content ? anonymizeGithub(it.html_content, handles) : null
    const name = (it.custom_id ?? new URL(it.url).pathname).replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '') || 'page'
    writeFileSync(
      join(outDir, `${name}.json`),
      JSON.stringify({ label: 'captured', endpoint: 'scrapes', url: it.url, provenance: provenance + (handles.size ? ' GitHub author handles replaced with placeholders.' : ''), response: { id: null, url_to_scrape: it.url, result: { html_content: html, markdown_content: md, page_metadata: { status_code: 200 } }, credits_consumed: null } }, null, 2),
    )
  }
  console.log(`Wrote ${items.length} fixtures to ${outDir}${handles.size ? ` (anonymized ${handles.size} handles)` : ''}`)
}

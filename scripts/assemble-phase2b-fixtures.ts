// Assembles committed fixtures from the Phase 2B captures (2026-12-12), applying privacy rules:
// GitHub handles -> stable placeholders (whole-word), profile display names replaced, emails removed,
// yc-oss records reduced to the fields the selection rule uses. Run once after capturing.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { readBatch, type BatchItem } from './batch-to-fixtures.ts'
import { parseOlostepJson } from '../src/lib/discovery/ycoss.ts'

const S = '.scratch'
const OUT_A = 'tests/fixtures/captured/modeA-multi'
const PROV = 'Captured live 2026-12-12 ~20:10-20:40 IST via Olostep batch scraping (connected tool). GitHub handles and profile names replaced with placeholders; otherwise unmodified.'
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi

const listItems = [...readBatch(`${S}/batch-lists.json`).items, ...(existsSync(`${S}/batch-lists2.json`) ? readBatch(`${S}/batch-lists2.json`).items : [])]
const pageItems: BatchItem[] = [
  ...readBatch(`${S}/batch-issues6.json`).items,
  ...readBatch(`${S}/batch-issues13.json`).items.filter((i) => !i.custom_id?.startsWith('profile-')),
  ...(existsSync(`${S}/batch-issues-r2.json`) ? readBatch(`${S}/batch-issues-r2.json`).items.filter((i) => !i.custom_id?.startsWith('profile-')) : []),
]
const NEEDED_PROFILES = new Set((process.env.PROFILES ?? '').split(',').filter(Boolean))
const profileItems = [...readBatch(`${S}/batch-profiles5.json`).items, ...(existsSync(`${S}/batch-profiles-r2.json`) ? readBatch(`${S}/batch-profiles-r2.json`).items : [])].filter((p) => NEEDED_PROFILES.has(new URL(p.url).pathname.slice(1)))

// One global handle map so the same person gets the same placeholder in every file.
const handles = new Map<string, string>()
const add = (h: string) => {
  if (!handles.has(h) && !/^(firecrawl|unclecode|apify|tavily-ai|exa-labs|jina-ai|login|signup)$/i.test(h)) handles.set(h, `author-${String(handles.size + 1).padStart(3, '0')}`)
}
for (const it of [...listItems, ...pageItems]) {
  for (const m of (it.markdown_content ?? '').matchAll(/Filter by author ([A-Za-z0-9-]{2,39}) opened/g)) add(m[1]!)
  for (const m of (it.markdown_content ?? '').matchAll(/\[([A-Za-z0-9-]{2,39})\]\(https:\/\/github\.com\/\1\)\s*\n+\s*opened/g)) add(m[1]!)
}
for (const p of profileItems) add(new URL(p.url).pathname.slice(1))
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const anon = (text: string) => {
  let out = text.replace(EMAIL, '[email removed]')
  // Whole-word, plus the URL-encoded form inside return links ("%2Fhandle").
  for (const [real, alias] of handles) out = out.replace(new RegExp(`(?:(?<=%2F)|(?<![A-Za-z0-9-]))${esc(real)}(?![A-Za-z0-9-])`, 'g'), alias)
  return out
}
const anonUrl = (u: string) => {
  const login = new URL(u).pathname.slice(1)
  return handles.has(login) ? `https://github.com/${handles.get(login)}` : u
}

mkdirSync(`${OUT_A}/pages`, { recursive: true })
writeFileSync(`${OUT_A}/lists.json`, JSON.stringify(listItems.map((it) => ({ label: 'captured', endpoint: 'scrapes', url: it.url, provenance: PROV, response: { id: null, result: { markdown_content: anon(it.markdown_content ?? ''), page_metadata: { status_code: 200 } } } })), null, 1))
for (const it of pageItems) {
  writeFileSync(`${OUT_A}/pages/${it.custom_id}.json`, JSON.stringify({ label: 'captured', endpoint: 'scrapes', url: it.url, provenance: PROV, response: { id: null, result: { markdown_content: anon(it.markdown_content ?? ''), page_metadata: { status_code: 200 } } } }, null, 1))
}
for (const p of profileItems) {
  const login = new URL(p.url).pathname.slice(1)
  const alias = handles.get(login)!
  // Replace the display name ("Real Name login" header line) before the handle itself.
  const md = (p.markdown_content ?? '').replace(new RegExp(`^.*?\\s+${esc(login)}\\s*$`, 'm'), `Author ${alias.slice(-3)} ${login}`)
  writeFileSync(`${OUT_A}/pages/profile-${alias}.json`, JSON.stringify({ label: 'captured', endpoint: 'scrapes', url: anonUrl(p.url), provenance: PROV, response: { id: null, result: { markdown_content: anon(md), page_metadata: { status_code: 200 } } } }, null, 1))
}
console.log(`Mode A: ${listItems.length} search pages, ${pageItems.length} issue pages, ${profileItems.length} profiles, ${handles.size} handles anonymized`)

// Mode B: emails removed from company pages.
for (const f of ['tests/fixtures/captured/modeB']) {
  for (const name of (await import('node:fs')).readdirSync(f)) {
    const d = JSON.parse(readFileSync(`${f}/${name}`, 'utf8'))
    const r = d.response.result
    if (r) {
      if (r.markdown_content) r.markdown_content = r.markdown_content.replace(EMAIL, '[email removed]')
      if (r.html_content) r.html_content = r.html_content.replace(EMAIL, '[email removed]')
      d.provenance += ' Email addresses removed.'
    }
    writeFileSync(`${f}/${name}`, JSON.stringify(d, null, 1))
  }
}

// yc-oss: all 172 records, only the fields the selection rule and prospect import use.
const raw = readFileSync('tests/fixtures/private/ycoss-ai-assistant-2026-12-12.raw', 'utf8')
const env = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))
const rows = (parseOlostepJson(env.markdown_content) as Array<Record<string, unknown>>).map((r) => ({ name: r.name, website: r.website, status: r.status, batch: r.batch, launched_at: r.launched_at, one_liner: r.one_liner, team_size: r.team_size, url: r.url }))
writeFileSync('tests/fixtures/captured/ycoss-ai-assistant-2026-12-12.json', JSON.stringify({ label: 'captured', endpoint: 'scrapes', url: 'https://yc-oss.github.io/api/tags/ai-assistant.json', provenance: 'Captured live 2026-12-12 ~20:15 IST via the Olostep connected tool (markdown, 316,804 characters, 172 records, not truncated). Reduced to the fields the selection rule uses; record order preserved.', response: { id: null, result: { markdown_content: JSON.stringify(rows), page_metadata: { status_code: 200 } } } }, null, 1))
console.log(`yc-oss: ${rows.length} records`)

// Synthetic fixture tests for the three recipes. Content is invented; see tests/helpers/sites.ts.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { JobRow, PriceRow, SourceCapture } from '../../src/types/index.ts'
import { extractPricing, verifyPricing } from '../../src/lib/recipes/pricing.ts'
import { extractJobs, verifyJobs } from '../../src/lib/recipes/jobs.ts'
import { extractKnowledge, selectArticleUrls, verifyKnowledge } from '../../src/lib/recipes/knowledge.ts'
import { parsePrice } from '../../src/lib/verification/price.ts'
import { docPage } from '../helpers/sites.ts'

const at = '2026-12-12T07:00:00.000Z'
const cap = (url: string, html: string | null, markdown: string | null = null, statusCode: number | null = 200): SourceCapture => ({ url, capturedAt: at, via: 'replay_fixture', requestId: null, html, markdown, statusCode })

// ---------- pricing ----------
const CATALOG = 'https://shop.test/catalog'
const card = (title: string, price: string, extra = '') => `<article class="product_pod"><h3><a href="/p/${encodeURIComponent(title)}" title="${title}">${title.slice(0, 8)}...</a></h3><p class="price_color">${price}</p>${extra}</article>`
const page = (...cards: string[]) => `<html><body>${cards.join('')}</body></html>`

test('pricing: normalizes thousands separators, garbled pounds and keeps the displayed string', () => {
  assert.deepEqual(parsePrice('$1,299.99'), { amount: 1299.99, currency: '$', normalized: '$1,299.99' })
  assert.equal(parsePrice('Â£51.77')?.currency, '£')
  assert.equal(parsePrice('Â£51.77')?.amount, 51.77)
  assert.equal(parsePrice('â‚¬12.50')?.currency, '€')
  assert.equal(parsePrice('1,299.00 USD')?.amount, 1299)
  for (const bad of ['$1,29.99', '$10 – $20', 'from $10', '£0', 'USD 2.333', '100', '$1,2,300']) assert.equal(parsePrice(bad), null, bad)
})

test('pricing: extracts each product with the price from its own card', () => {
  const c = cap(CATALOG, page(card('Brass Lamp', '£1,299.00', '<p>In stock</p>'), card('Oak Chair', 'Â£249.50'), card('Wool Rug', '£89.99')))
  const rows = extractPricing([c])
  assert.equal(rows.length, 3)
  assert.deepEqual(rows.map((r) => [r.product, r.amount, r.currency]), [['Brass Lamp', 1299, '£'], ['Oak Chair', 249.5, '£'], ['Wool Rug', 89.99, '£']])
  assert.equal(rows[0]!.availability, 'In stock')
  assert.equal(rows[0]!.productUrl, 'https://shop.test/p/Brass%20Lamp')
  const v = verifyPricing(rows, [c])
  assert.equal(v.status, 'VERIFIED')
})

test('pricing: swapped prices are caught even though every token is on the page', () => {
  const c = cap(CATALOG, page(card('A Lamp', '£10.00'), card('B Chair', '£20.00'), card('C Rug', '£30.00')))
  const rows = extractPricing([c])
  const swapped: PriceRow[] = rows.map((r, i) => ({ ...r, displayedPrice: rows[(i + 1) % 3]!.displayedPrice, amount: rows[(i + 1) % 3]!.amount }))
  const v = verifyPricing(swapped, [c])
  assert.equal(v.status, 'FAILED')
  assert.equal(v.dropped.filter((d) => d.check === 'price_association').length, 3)
})

test('pricing: ambiguous cards (two prices) are not extracted and a page with none is insufficient evidence', () => {
  const ambiguous = cap(CATALOG, page(card('Bundle', '£10 – £20'), card('Sale Item', '£5.00 <s>£9.00</s>')))
  assert.equal(extractPricing([ambiguous]).length, 0)
  assert.equal(verifyPricing([], [ambiguous]).status, 'INSUFFICIENT_EVIDENCE')
})

test('pricing: a product with no card on the page, or on two cards, is dropped', () => {
  const c = cap(CATALOG, page(card('Twin', '£1.00'), card('Twin', '£1.00'), card('Solo', '£2.00')))
  const ghost: PriceRow = { product: 'Ghost', displayedPrice: '£3.00', amount: 3, currency: '£', availability: null, productUrl: null, sourceUrl: CATALOG, extractedAt: at }
  const twin: PriceRow = { ...ghost, product: 'Twin', displayedPrice: '£1.00', amount: 1 }
  const v = verifyPricing([ghost, twin], [c])
  assert.deepEqual(v.dropped.map((d) => d.check), ['card_missing', 'card_ambiguous'])
})

test('pricing: duplicates and mismatched normalization are rejected', () => {
  const c = cap(CATALOG, page(card('One', '£1.00'), card('Two', '£2.00'), card('Three', '£3.00')))
  const rows = extractPricing([c])
  const v = verifyPricing([...rows, rows[0]!, { ...rows[1]!, product: 'Two', amount: 99 }], [c])
  assert.ok(v.dropped.some((d) => d.check === 'duplicate'))
  assert.equal(v.rows.length, 3)
})

// ---------- jobs ----------
const BOARD = 'https://job-boards.greenhouse.io/acmetest'
const gh = (id: number, title: string, loc: string) => `<tr class="job-post"><td class="cell"><a href="${BOARD}/jobs/${id}"><p class="body body--medium">${title}</p><p class="body body__secondary body--metadata">${loc}</p></a></td></tr>`
const ghPage = (...rows: string[]) => `<table>${rows.join('')}</table>`

test('jobs: Greenhouse rows keep title, location and link from the same listing', () => {
  const c = cap(BOARD, ghPage(gh(1, 'Backend Engineer', 'Bengaluru, India'), gh(2, 'Designer', 'Remote - Europe'), gh(3, 'Recruiter', 'Lahore, Pakistan')))
  const rows = extractJobs([c])
  assert.equal(rows.length, 3)
  assert.equal(rows[0]!.company, 'Acmetest')
  assert.equal(rows[1]!.remote, 'remote', 'stated in the location text')
  assert.equal(rows[0]!.remote, null, 'never inferred')
  assert.equal(rows[0]!.salary, null)
  assert.equal(verifyJobs(rows, [c]).status, 'VERIFIED')
})

test('jobs: Lever postings parse team, commitment and an explicit workplace type', () => {
  const url = 'https://jobs.lever.co/acmetest'
  const post = (id: string, title: string, loc: string, wt = '') => `<div class="posting" data-qa-posting-id="${id}"><a class="posting-title" href="${url}/${id}"><h5 data-qa="posting-name">${title}</h5><div class="posting-categories"><span class="sort-by-location location">${loc}</span><span class="sort-by-team">Engineering</span><span class="sort-by-commitment">Full-time</span>${wt ? `<span class="workplaceTypes">${wt}</span>` : ''}</div></a><a href="${url}/${id}/apply">Apply</a></div>`
  const c = cap(url, `<div>${post('a1', 'SRE', 'Berlin', 'Hybrid')}${post('a2', 'PM', 'New York')}${post('a3', 'ML Engineer', 'Toronto')}</div>`)
  const rows = extractJobs([c])
  assert.deepEqual(rows.map((r) => [r.title, r.location, r.department, r.employmentType, r.remote]), [
    ['SRE', 'Berlin', 'Engineering', 'Full-time', 'hybrid'],
    ['PM', 'New York', 'Engineering', 'Full-time', null],
    ['ML Engineer', 'Toronto', 'Engineering', 'Full-time', null],
  ])
  assert.equal(verifyJobs(rows, [c]).status, 'VERIFIED')
})

test('jobs: missing location, duplicate listing and cross-listing fields are dropped', () => {
  const c = cap(BOARD, ghPage(gh(1, 'Backend Engineer', 'Bengaluru'), gh(2, 'Designer', ''), gh(3, 'Recruiter', 'Lahore')))
  const rows = extractJobs([c])
  const crossed: JobRow = { ...rows[0]!, location: 'Lahore' }
  const v = verifyJobs([rows[0]!, rows[0]!, rows[1]!, crossed], [c])
  assert.deepEqual(v.dropped.map((d) => d.check), ['duplicate', 'missing_field', 'duplicate'])
  const v2 = verifyJobs([{ ...rows[2]!, location: 'Bengaluru' }], [c])
  assert.equal(v2.dropped[0]!.check, 'association')
})

test('jobs: closed listings, invented salary and inferred remote status are rejected', () => {
  const c = cap(BOARD, ghPage(gh(1, 'Backend Engineer', 'Bengaluru'), gh(2, 'Old Role (no longer accepting applications)', 'Pune'), gh(3, 'Designer', 'Delhi')))
  const rows = extractJobs([c])
  const v = verifyJobs([rows[1]!, { ...rows[0]!, salary: '$200k' }, { ...rows[2]!, remote: 'remote' }], [c])
  assert.deepEqual(v.dropped.map((d) => d.check), ['closed', 'fabricated_field', 'inferred_field'])
})

test('jobs: the real captured Spotify board (no open roles) is insufficient evidence, not a failure', () => {
  const f = JSON.parse(readFileSync('tests/fixtures/captured/lever-spotify-2026-12-12.json', 'utf8'))
  const c = cap(f.url, f.response.result.html_content, f.response.result.markdown_content)
  const rows = extractJobs([c])
  assert.equal(rows.length, 0)
  assert.equal(verifyJobs(rows, [c]).status, 'INSUFFICIENT_EVIDENCE')
})

// ---------- knowledge ----------
const DOCS = 'https://docs.acme.test/docs'
const para = (n: number) => `Paragraph number ${n} explains how the feature works in enough detail to be useful to someone reading it for the first time today.`

test('knowledge: picks distinct same-site articles and skips login, pricing and other hosts', () => {
  const picked = selectArticleUrls(DOCS, [DOCS, `${DOCS}/a`, `${DOCS}/a#x`, `${DOCS}/a?ref=1`, 'https://docs.acme.test/login', 'https://docs.acme.test/pricing', 'https://other.test/docs/b', `${DOCS}/guides/b`, 'https://docs.acme.test/logo.png'])
  assert.deepEqual(picked, [`${DOCS}/a`, `${DOCS}/guides/b`])
})

test('knowledge: extracts verbatim excerpts, skipping navigation and footers', () => {
  const caps = [1, 2, 3].map((n) => cap(`${DOCS}/p${n}`, null, docPage(`p${n}`, `Page ${n}`, para(n))))
  const rows = extractKnowledge(caps)
  assert.equal(rows.length, 3)
  assert.equal(rows[0]!.title, 'Page 1')
  assert.equal(rows[0]!.excerpt, para(1))
  assert.equal(verifyKnowledge(rows, caps).status, 'VERIFIED')
})

test('knowledge: fabricated excerpts, duplicates, short and empty records are rejected', () => {
  const caps = [1, 2, 3].map((n) => cap(`${DOCS}/p${n}`, null, docPage(`p${n}`, `Page ${n}`, para(n))))
  const rows = extractKnowledge(caps)
  const v = verifyKnowledge(
    [{ ...rows[0]!, excerpt: rows[0]!.excerpt.replace('useful', 'essential') }, rows[1]!, rows[1]!, { ...rows[2]!, excerpt: 'Too short' }, { ...rows[2]!, title: '' }],
    caps,
  )
  assert.deepEqual(v.dropped.map((d) => d.check), ['fabricated_excerpt', 'duplicate', 'short_excerpt', 'missing_field'])
  assert.equal(v.status, 'PARTIAL')
})

test('knowledge: a passage repeated across pages is boilerplate, and wrong source attribution fails', () => {
  const same = 'This exact sentence appears on every page of the site because it is part of the shared layout and footer.'
  const caps = [1, 2, 3].map((n) => cap(`${DOCS}/p${n}`, null, `# Page ${n}\n\n${same}`))
  const v = verifyKnowledge(extractKnowledge(caps), caps)
  assert.ok(v.dropped.every((d) => d.check === 'boilerplate' || d.check === 'duplicate'))
  assert.equal(v.rows.length, 0)
  const good = [1, 2].map((n) => cap(`${DOCS}/q${n}`, null, docPage('q', `Q${n}`, para(n + 10))))
  const rows = extractKnowledge(good)
  const misattributed = verifyKnowledge([{ ...rows[0]!, sourceUrl: good[1]!.url }], good)
  assert.equal(misattributed.dropped[0]!.check, 'fabricated_excerpt')
  const invalid = verifyKnowledge([{ ...rows[0]!, sourceUrl: 'not a url' }], good)
  assert.equal(invalid.dropped[0]!.check, 'source')
})

test('knowledge: navigation-only pages produce no records', () => {
  const c = cap(`${DOCS}/nav`, null, '[Home](/)\n[Docs](/docs)\n\n- [A](/a)\n- [B](/b)\n\n| x | y |')
  assert.equal(extractKnowledge([c]).length, 0)
  assert.equal(verifyKnowledge([], [c]).status, 'INSUFFICIENT_EVIDENCE')
})

test('all recipes: an unreachable source is a failure, not insufficient evidence', () => {
  const dead = cap(CATALOG, null, null, 503)
  assert.equal(verifyPricing([], [dead]).status, 'FAILED')
  assert.equal(verifyJobs([], [dead]).status, 'FAILED')
  assert.equal(verifyKnowledge([], [dead]).status, 'FAILED')
})

// ---------- Bug 2 regression: every populated pricing field must match its own card ----------

test('pricing (bug 2 regression): another product\'s URL or a changed availability is rejected', () => {
  const c = cap(CATALOG, page(card('Brass Lamp', '£10.00', '<p>In stock</p>'), card('Oak Chair', '£20.00', '<p>In stock</p>'), card('Wool Rug', '£30.00', '<p>In stock</p>')))
  const rows = extractPricing([c])
  assert.equal(verifyPricing(rows, [c]).status, 'VERIFIED')
  const wrongUrl = { ...rows[0]!, productUrl: rows[1]!.productUrl }
  const wrongAvail = { ...rows[1]!, availability: 'Sold out' }
  const invented = { ...rows[2]!, productUrl: 'https://shop.test/p/elsewhere' }
  const v = verifyPricing([wrongUrl, wrongAvail, invented], [c])
  assert.deepEqual(v.dropped.map((d) => d.check), ['url_association', 'availability_association', 'url_association'])
  assert.notEqual(v.status, 'VERIFIED')
  assert.equal(v.checks.find((x) => x.id === 'all_fields_match_card')!.passed, false)
})

test('pricing: adding availability where the card shows none is rejected', () => {
  const c = cap(CATALOG, page(card('A', '£1.00'), card('B', '£2.00'), card('C', '£3.00')))
  const rows = extractPricing([c])
  assert.equal(verifyPricing([{ ...rows[0]!, availability: 'In stock' }], [c]).dropped[0]!.check, 'availability_association')
})

test('jobs and knowledge: invented department, employment type, company, title and category are rejected', () => {
  const gc = cap(BOARD, ghPage(gh(1, 'Backend Engineer', 'Bengaluru'), gh(2, 'Designer', 'Delhi'), gh(3, 'Recruiter', 'Pune')))
  const jr = extractJobs([gc])
  const jv = verifyJobs([{ ...jr[0]!, department: 'Finance' }, { ...jr[1]!, employmentType: 'Contract' }, { ...jr[2]!, company: 'Other Co' }], [gc])
  assert.deepEqual(jv.dropped.map((d) => d.check), ['fabricated_field', 'fabricated_field', 'fabricated_field'])
  const kc = [1, 2].map((n) => cap(`${DOCS}/sec/p${n}`, null, docPage(`p${n}`, `Page ${n}`, para(n))))
  const kr = extractKnowledge(kc)
  const kv = verifyKnowledge([{ ...kr[0]!, title: 'Made-up title' }, { ...kr[1]!, category: 'billing' }], kc)
  assert.deepEqual(kv.dropped.map((d) => d.check), ['fabricated_field', 'fabricated_field'])
})

// ---------- Captured live responses (Olostep, 2026-12-12) ----------

const captured = (name: string) => {
  const f = JSON.parse(readFileSync(`tests/fixtures/captured/${name}`, 'utf8'))
  return cap(f.url, f.response.result.html_content, f.response.result.markdown_content)
}

test('live capture: Greenhouse (Anthropic) rows parse with department, badge stripped and stated remote only', () => {
  const c = captured('greenhouse-anthropic-2026-12-12.json')
  const rows = extractJobs([c])
  assert.equal(rows.length, 7)
  assert.ok(rows.every((r) => r.department === 'AI Research & Engineering' && r.company === 'Anthropic'))
  assert.equal(rows[0]!.title, 'Anthropic Fellows Program, AI Safety & Security', 'HTML entities decoded')
  assert.equal(rows[3]!.title, '[Expression of Interest] Research Manager, Interpretability', 'leading space trimmed')
  assert.equal(rows[6]!.title, 'Product Engineer, Finetuning', 'the New badge is not part of the title')
  assert.equal(rows[2]!.remote, 'remote', '"Remote-Friendly" is stated on the listing')
  assert.equal(rows[1]!.remote, null)
  const v = verifyJobs(rows, [c])
  assert.equal(v.status, 'VERIFIED')
  assert.equal(v.rows.length, 7, 'same title in two cities is two listings, not a duplicate')
})

test('live capture: Books to Scrape cards parse with full titles, garbling-safe prices and availability', () => {
  const c = captured('books-toscrape-2026-12-12.json')
  const rows = extractPricing([c])
  assert.equal(rows.length, 20)
  assert.equal(rows[0]!.product, 'A Light in the Attic', 'full title from the title attribute, not the truncated link text')
  assert.equal(rows[0]!.currency, '£')
  assert.ok(rows.every((r) => r.amount > 0 && r.availability === 'In stock'))
  assert.ok(rows.every((r) => r.productUrl?.startsWith('https://books.toscrape.com/catalogue/')))
  const v = verifyPricing(rows, [c])
  assert.equal(v.status, 'VERIFIED')
  assert.equal(v.dropped.length, 0)
})

test('live capture: the YC AI directory renders no companies without JavaScript', () => {
  const c = captured('yc-ai-directory-2026-12-12.json')
  assert.match(c.markdown!, /Browse 0 of the top/)
  assert.equal((c.markdown!.match(/\/companies\/[a-z0-9-]+\)/g) ?? []).filter((l) => !/industry|location/.test(l)).length, 0)
})

// Fresh discovery over a MOCKED transport: no network, no credits. Shows parsing, de-duplication and the
// budget path. It does not show that the live Olostep search behaves the same way.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { candidatesFrom, classify, discoverCompanies, domainsInRequest, requestedCount } from '../../src/lib/discovery/web.ts'

const links = [
  { url: 'https://www.acme-voice.com/pricing', title: 'Acme Voice', description: 'AI receptionist for dentists' },
  { url: 'https://acme-voice.com/', title: 'Acme', description: null },
  { url: 'https://www.linkedin.com/company/acme-voice', title: 'Acme on LinkedIn', description: null },
  { url: 'https://www.ycombinator.com/companies/rezora-io', title: 'Rezora', description: null },
  { url: 'https://rezora.io/', title: 'Rezora IO', description: null },
  { url: 'https://callbird.ai/', title: 'Callbird', description: 'Voice agents' },
]

test('discovery: domains de-duplicated, directories never become companies, researched ones excluded', () => {
  const c = candidatesFrom(links, ['rezora.io'])
  assert.deepEqual(c.map((x) => x.domain), ['acme-voice.com', 'callbird.ai'])
  assert.equal(c[0]!.sources.length, 2)
})

test('discovery: typed domains skip the search; sentences do not', () => {
  assert.deepEqual(domainsInRequest('rezora.io, https://www.acme.com/x'), ['rezora.io', 'acme.com'])
  assert.deepEqual(domainsInRequest('voice ai for dentists'), [])
})

test('discovery: one search call through the ledger; refused when the budget is too small', async () => {
  const calls: string[] = []
  const fetcher = async (u: string) => {
    calls.push(u)
    return new Response(JSON.stringify({ id: 'search_1', result: { links } }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const ledger = new CreditLedger({ maxPerRun: 20, maxPerProspect: 20 })
  const client = new OlostepClient({ apiKey: 'mock', ledger, runId: 't', fetcher, sleep: async () => {} })
  const r = await discoverCompanies(client, 'AI voice agents for dental clinics', { limit: 20 })
  assert.equal(r.searched, true)
  assert.equal(calls.length, 1)
  assert.ok(calls[0]!.endsWith('/v1/searches'))
  assert.equal(r.candidates.length, 3)

  const typed = await discoverCompanies(client, 'acme.com', {})
  assert.equal(typed.searched, false)
  assert.equal(calls.length, 1, 'typed domains spend nothing')

  const poor = new OlostepClient({ apiKey: 'mock', ledger: new CreditLedger({ maxPerRun: 2, maxPerProspect: 2 }), runId: 't', fetcher, sleep: async () => {} })
  await assert.rejects(() => discoverCompanies(poor, 'voice ai', {}))
  assert.equal(calls.length, 1, 'over-budget search never reaches the network')
})

test('discovery: every result is accounted for, and requested counts are read from the request', () => {
  const r = classify(links, ['rezora.io'])
  assert.deepEqual(r.stats, { links: 6, directories: 2, duplicates: 1, alreadyResearched: 1, candidates: 2 })
  assert.equal(r.directories.length, 2)
  assert.equal(requestedCount('Find 15 AI voice agent companies serving dental clinics'), 15)
  assert.equal(requestedCount('recruitment software that needs job data'), null)
  assert.equal(requestedCount('show 12 startups'), 12)
})

test('search pricing: 15 credits as documented; unbounded variants are refused before the network', async () => {
  const { estimateFor } = await import('../../src/lib/credits/ledger.ts')
  assert.equal(estimateFor('POST', 'v1/searches', { query: 'x', limit: 5 }).credits, 15)
  assert.equal(estimateFor('POST', 'v1/searches', { query: 'x', limit: 25 }).credits, 15, 'limit does not change the price')
  assert.equal(estimateFor('POST', 'v1/searches', { query: 'x', scrape_options: { formats: ['markdown'] } }).credits, null)
  assert.equal(estimateFor('POST', 'v1/searches', { query: 'x', category: { type: 'companies' } }).credits, null)
  let sent = 0
  const client = new OlostepClient({ apiKey: 'mock', ledger: new CreditLedger({ maxPerRun: 100, maxPerProspect: 100 }), runId: 't', fetcher: async () => { sent++; return new Response('{}') }, sleep: async () => {} })
  await assert.rejects(() => (client as unknown as { request: (s: unknown, c: unknown) => Promise<unknown> }).request({ method: 'POST', path: 'v1/searches', body: { query: 'x', category: { type: 'companies' } }, schema: { safeParse: () => ({ success: false }) }, idempotent: false }, {}))
  assert.equal(sent, 0)
  const body = readFileSync('src/lib/discovery/web.ts', 'utf8')
  assert.match(body, /client\.search\(\{ query, limit \}\)/, 'discovery sends only query and limit')
})

// Fresh discovery over a MOCKED transport: no network, no credits. Shows parsing, de-duplication and the
// budget path. It does not show that the live Olostep search behaves the same way.
import test from 'node:test'
import assert from 'node:assert/strict'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { candidatesFrom, discoverCompanies, domainsInRequest } from '../../src/lib/discovery/web.ts'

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
  const ledger = new CreditLedger({ maxPerRun: 10, maxPerProspect: 10 })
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

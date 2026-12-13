// Seller profile and ICP: the ICP drives the search query and the fit verdict, from evidence only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { discoverCompanies } from '../../src/lib/discovery/web.ts'
import { buildDiscoveryQuery, matchIcp, suggestedBuyerRole, SUGGESTED_ICPS, type TargetingProfile } from '../../src/lib/discovery/icp.ts'

const P: TargetingProfile = { sellerWebsite: 'olostep.com', icp: 'AI voice agent companies serving healthcare and real estate businesses' }

test('ICP reaches the Olostep search body as the query, with preferences', async () => {
  const q = buildDiscoveryQuery({ ...P, prefs: { geography: 'United States' } })
  assert.match(q, /AI voice agent companies serving healthcare and real estate businesses in United States/)
  const bodies: string[] = []
  const fetcher = async (_u: string, init?: RequestInit) => { bodies.push(String(init?.body)); return new Response(JSON.stringify({ id: 's', result: { links: [] } }), { status: 200, headers: { 'content-type': 'application/json' } }) }
  const client = new OlostepClient({ apiKey: 'mock', ledger: new CreditLedger({ maxPerRun: 20, maxPerProspect: 20 }), runId: 't', fetcher, sleep: async () => {} })
  await discoverCompanies(client, q, { limit: 10 })
  assert.match(JSON.parse(bodies[0]!).query, /healthcare and real estate/)
})

test('fit reflects evidence: match, partial, not a match, unknown', () => {
  assert.equal(matchIcp('AI voice agents that answer calls for dental clinics and real estate brokerages', P).verdict, 'match')
  const partial = matchIcp('AI voice agents for the financial services industry', P)
  assert.equal(partial.verdict, 'partial'); assert.ok(partial.missing.includes('healthcare'))
  assert.equal(matchIcp('A smart wristband for runners', P).verdict, 'not_a_match')
  assert.equal(matchIcp('', P).verdict, 'unknown')
  assert.equal(matchIcp('AI voice agents for clinics and realtors', { ...P, prefs: { exclusions: 'clinics' } }).verdict, 'not_a_match')
})

test('unknown stays unknown: company size and geography are never guessed', () => {
  const f = matchIcp('AI voice agents for clinics and realtors', { ...P, prefs: { companySize: '11-50', geography: 'Germany' } })
  assert.deepEqual(f.unknown, ['company size', 'geography'])
  assert.equal(f.verdict, 'match', 'unknowns neither help nor hurt')
  assert.match(suggestedBuyerRole(P.icp), /\(suggested, not identified\)$/)
  assert.match(suggestedBuyerRole(P.icp, 'VP Engineering'), /your target role/)
})

test('saved directory: the Olostep ICP suggestions find real matches in the 172 companies', () => {
  const dir = JSON.parse(readFileSync('web/data/snapshot.json', 'utf8')).directory.rows as Array<{ name: string; oneLiner: string | null }>
  assert.equal(dir.length, 172)
  assert.equal(SUGGESTED_ICPS['olostep.com']!.length, 4)
  const fits = dir.map((r) => matchIcp(r.oneLiner ?? '', P))
  assert.ok(fits.some((f) => f.verdict === 'match' || f.verdict === 'partial'))
  assert.ok(fits.some((f) => f.verdict === 'not_a_match'))
})

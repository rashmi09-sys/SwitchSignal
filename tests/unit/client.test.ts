// Offline tests with a mocked transport. They show the client's behaviour, not that the live API works.
import test from 'node:test'
import assert from 'node:assert/strict'
import { OlostepClient, type Fetcher } from '../../src/lib/olostep/client.ts'
import { CreditLedger, estimateFor, summarize } from '../../src/lib/credits/ledger.ts'
import { MemoryCache } from '../../src/lib/storage/cache.ts'
import { OlostepError } from '../../src/lib/olostep/errors.ts'

const okScrape = (credits: number | null = 1) => ({ id: 'scrape_1', result: { markdown_content: '# Hi', html_content: null, page_metadata: { status_code: 200 } }, credits_consumed: credits })
const json = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })

function make(fetcher: Fetcher, { maxPerRun = 50, maxPerProspect = 20, cache = null as MemoryCache | null, maxRetries = 2 } = {}) {
  const ledger = new CreditLedger({ maxPerRun, maxPerProspect })
  const calls: Array<{ url: string; init: RequestInit }> = []
  const client = new OlostepClient({
    apiKey: 'test-key',
    ledger,
    runId: 'run_test',
    cache,
    maxRetries,
    sleep: async () => {},
    fetcher: async (url, init) => {
      calls.push({ url, init })
      return fetcher(url, init)
    },
  })
  return { client, ledger, calls }
}

const scrapeBody = { url_to_scrape: 'https://a.test/', formats: ['markdown' as const] }

test('client: records actual credits and request id from a successful scrape', async () => {
  const { client, ledger, calls } = make(async () => json(200, okScrape(1)))
  const r = await client.scrape(scrapeBody, { prospectId: 'p1' })
  assert.equal(r.result.markdown_content, '# Hi')
  assert.equal(calls[0]!.url, 'https://api.olostep.com/v1/scrapes')
  assert.equal((calls[0]!.init.headers as Record<string, string>).Authorization, 'Bearer test-key')
  const e = ledger.events[0]!
  assert.equal(e.actualCredits, 1)
  assert.equal(e.estimatedCredits, 1)
  assert.equal(e.requestId, 'scrape_1')
  assert.equal(e.prospectId, 'p1')
})

test('client: a missing credits_consumed stays null and is never counted as zero', async () => {
  const { client, ledger } = make(async () => json(200, okScrape(null)))
  await client.scrape(scrapeBody)
  const s = ledger.summary()
  assert.equal(ledger.events[0]!.actualCredits, null)
  assert.equal(s.actual, 0)
  assert.equal(s.estimatedUnreported, 1)
  assert.equal(s.complete, false)
})

test('client: 402 halts all further spending', async () => {
  const { client, ledger, calls } = make(async () => json(402, { error: { code: 'usage_limit_reached' } }))
  await assert.rejects(client.scrape(scrapeBody), (e: OlostepError) => e.errorClass === 'credits_exhausted')
  assert.ok(ledger.halted)
  await assert.rejects(client.scrape(scrapeBody), (e: OlostepError) => e.errorClass === 'halted')
  assert.equal(calls.length, 1, 'second call never reached the network')
  assert.equal(ledger.events.at(-1)!.status, 'refused_by_budget')
})

test('client: invalid credentials, 404 and other 4xx are not retried', async () => {
  for (const [status, cls] of [[401, 'invalid_credentials'], [404, 'not_found'], [400, 'bad_request']] as const) {
    const { client, calls } = make(async () => json(status, {}))
    await assert.rejects(client.scrape(scrapeBody), (e: OlostepError) => e.errorClass === cls)
    assert.equal(calls.length, 1)
  }
})

test('client: 429 is retried within the limit, then gives up', async () => {
  let n = 0
  const { client, ledger, calls } = make(async () => (++n < 3 ? json(429, {}) : json(200, okScrape(1))))
  await client.scrape(scrapeBody)
  assert.equal(calls.length, 3)
  assert.deepEqual(ledger.events.map((e) => [e.status, e.retryCount]), [[429, 0], [429, 1], [200, 2]])
  const always = make(async () => json(429, {}), { maxRetries: 2 })
  await assert.rejects(always.client.scrape(scrapeBody), (e: OlostepError) => e.errorClass === 'rate_limited')
  assert.equal(always.calls.length, 3)
})

test('client: a chargeable POST with a network failure or 5xx is never retried blindly', async () => {
  const net = make(async () => {
    throw new TypeError('fetch failed')
  })
  await assert.rejects(net.client.scrape(scrapeBody), (e: OlostepError) => e.errorClass === 'ambiguous_outcome')
  assert.equal(net.calls.length, 1)
  const five = make(async () => json(502, {}))
  await assert.rejects(five.client.scrape(scrapeBody), (e: OlostepError) => e.errorClass === 'ambiguous_outcome')
  assert.equal(five.calls.length, 1)
})

test('client: GET polling retries network errors and server errors', async () => {
  let n = 0
  const { client, calls } = make(async () => {
    n++
    if (n === 1) throw new TypeError('reset')
    if (n === 2) return json(503, {})
    return json(200, { id: 'b1', status: 'completed' })
  })
  const b = await client.getBatch('b1')
  assert.equal(b.status, 'completed')
  assert.equal(calls.length, 3)
  assert.equal(calls[0]!.init.method, 'GET')
  assert.ok(!('body' in calls[0]!.init))
})

test('client: empty, malformed and unexpected responses are classified', async () => {
  const cases: Array<[Response, string]> = [
    [json(200, ''), 'empty_response'],
    [json(200, '<html>oops'), 'malformed_response'],
    [json(200, { result: 'not an object' }), 'unexpected_schema'],
  ]
  for (const [res, cls] of cases) {
    const { client } = make(async () => res)
    await assert.rejects(client.scrape(scrapeBody), (e: OlostepError) => e.errorClass === cls)
  }
})

test('client: budgets refuse calls before they are made, per run and per prospect', async () => {
  const { client, calls, ledger } = make(async () => json(200, okScrape(1)), { maxPerRun: 2, maxPerProspect: 1 })
  await client.scrape(scrapeBody, { prospectId: 'p1' })
  await assert.rejects(client.scrape({ ...scrapeBody, url_to_scrape: 'https://b.test/' }, { prospectId: 'p1' }), (e: OlostepError) => e.errorClass === 'budget_refused')
  await client.scrape({ ...scrapeBody, url_to_scrape: 'https://c.test/' }, { prospectId: 'p2' })
  await assert.rejects(client.scrape({ ...scrapeBody, url_to_scrape: 'https://d.test/' }, { prospectId: 'p3' }), /Run budget/)
  assert.equal(calls.length, 2)
  assert.equal(ledger.events.filter((e) => e.status === 'refused_by_budget').length, 2)
})

test('client: an endpoint with no estimate is refused rather than spent blindly', () => {
  const ledger = new CreditLedger({ maxPerRun: 100, maxPerProspect: 100 })
  assert.match(ledger.canSpend(null, null)!, /no cost estimate/)
  assert.equal(estimateFor('POST', 'v1/batches', { items: [1, 2, 3] }).credits, 3)
  assert.equal(estimateFor('POST', 'v1/scrapes', { llm_extract: {} }).credits, 20)
  assert.equal(estimateFor('GET', 'user/credits/info').credits, 0)
})

test('client: identical requests are served from cache without spending', async () => {
  const cache = new MemoryCache()
  const { client, calls, ledger } = make(async () => json(200, okScrape(1)), { cache })
  await client.scrape(scrapeBody)
  await client.scrape(scrapeBody)
  assert.equal(calls.length, 1)
  const s = ledger.summary()
  assert.equal(s.cacheHits, 1)
  assert.equal(s.actual, 1)
})

test('client: batch items page through the integer cursor and retrieve passes formats', async () => {
  const pages = [{ items: [{ custom_id: 'a', retrieve_id: 'r1', url: 'https://a.test' }], cursor: 1 }, { items: [{ custom_id: 'b', retrieve_id: 'r2', url: 'https://b.test' }] }]
  let i = 0
  const { client, calls } = make(async (url) => (url.includes('/retrieve') ? json(200, { markdown_content: 'x' }) : json(200, pages[i++])))
  const items = await client.batchItems('b1')
  assert.deepEqual(items.map((x) => x.custom_id), ['a', 'b'])
  assert.match(calls[1]!.url, /items\?cursor=1$/)
  await client.retrieve('r1', ['markdown'])
  assert.match(calls.at(-1)!.url, /retrieve\?retrieve_id=r1&formats=markdown$/)
})

test('credits: unknown costs block further spending and summaries keep certainty apart', () => {
  const base = { runId: 'r', prospectId: null, method: 'POST' as const, endpoint: 'v1/x', requestedAt: '', durationMs: 0, estimateBasis: '', retryCount: 0, cache: 'miss' as const, errorClass: null, requestId: null }
  const s = summarize([
    { ...base, status: 200, actualCredits: 2, estimatedCredits: 1 },
    { ...base, status: 200, actualCredits: null, estimatedCredits: 5 },
    { ...base, status: 200, actualCredits: null, estimatedCredits: null },
    { ...base, status: 'cache_hit', actualCredits: null, estimatedCredits: 1 },
    { ...base, status: 'refused_by_budget', actualCredits: null, estimatedCredits: 1 },
  ])
  assert.deepEqual(s, { actual: 2, estimatedUnreported: 5, unknownCalls: 1, calls: 3, cacheHits: 1, complete: false })
  const ledger = new CreditLedger({ maxPerRun: 100, maxPerProspect: 100 })
  ledger.record({ ...base, status: 200, actualCredits: null, estimatedCredits: null })
  assert.match(ledger.canSpend(1, null)!, /unknown cost/)
})

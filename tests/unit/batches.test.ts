// Regression tests for the two live incidents of 2026-12-12 (23 duplicate credits).
import test from 'node:test'
import assert from 'node:assert/strict'
import { OlostepClient, type Fetcher } from '../../src/lib/olostep/client.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { MemoryBatchRegistry, submitBatchOnce, refreshBatch, resolveUnknown, DuplicateBatchError } from '../../src/lib/olostep/batches.ts'

const items = (n: number, prefix = 'p') => Array.from({ length: n }, (_, i) => ({ custom_id: `${prefix}${i}`, url: `https://site.test/${prefix}/${i}` }))
const make = (fetcher: Fetcher) => {
  const calls: string[] = []
  const client = new OlostepClient({ apiKey: 'k', ledger: new CreditLedger({ maxPerRun: 500, maxPerProspect: 500 }), runId: 'r', sleep: async () => {}, fetcher: async (u, i) => { calls.push(`${i.method} ${u}`); return fetcher(u, i) } })
  return { client, calls }
}
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

test('incident 1: a batch POST that loses its connection blocks every resubmission of those URLs', async () => {
  const reg = new MemoryBatchRegistry()
  const { client, calls } = make(async () => { throw new TypeError('MCP server connection lost') })
  await assert.rejects(submitBatchOnce(client, reg, items(12)), (e: Error) => /may have run/.test(e.message))
  assert.equal(reg.records[0]!.state, 'unknown', 'the attempt is on record even without a batch id')
  await assert.rejects(submitBatchOnce(client, reg, items(12)), DuplicateBatchError)
  await assert.rejects(submitBatchOnce(client, reg, items(3)), DuplicateBatchError, 'even a subset is blocked')
  assert.equal(calls.length, 1, 'no second POST went out')
  // After a person finds the batch in Developer > Logs, it becomes a normal in-progress batch.
  resolveUnknown(reg, reg.records[0]!.key, { batchId: 'batch_10qt0zwmybej' }, 'Rashmi')
  assert.equal(reg.records[0]!.state, 'in_progress')
  assert.equal(reg.records[0]!.id, 'batch_10qt0zwmybej')
})

test('incident 2: a batch that looks stuck in progress cannot be partly resubmitted', async () => {
  const reg = new MemoryBatchRegistry()
  let n = 0
  const { client, calls } = make(async (u) => (u.includes('/v1/batches/') ? ok({ id: 'batch_u236sb1k8xdj', status: 'in_progress', completed_urls: 0 }) : ok({ id: `batch_${++n}`, status: 'in_progress' })))
  await submitBatchOnce(client, reg, items(17))
  await refreshBatch(client, reg, 'batch_1')
  await assert.rejects(submitBatchOnce(client, reg, items(11)), (e: DuplicateBatchError) => /have not finished/.test(e.message) && e.existing[0]!.id === 'batch_1')
  assert.equal(calls.filter((c) => c.startsWith('POST')).length, 1)
})

test('the same URL set returns the existing batch instead of posting again; a failed batch may be retried', async () => {
  const reg = new MemoryBatchRegistry()
  let n = 0
  const { client, calls } = make(async (u) => (u.includes('/v1/batches/') ? ok({ id: 'batch_1', status: 'completed' }) : ok({ id: `batch_${++n}`, status: 'in_progress' })))
  const first = await submitBatchOnce(client, reg, items(5), { formats: ['markdown'] })
  const again = await submitBatchOnce(client, reg, [...items(5)].reverse(), { formats: ['markdown'] })
  assert.equal(again.reused, true)
  assert.equal(again.record.id, first.record.id)
  await refreshBatch(client, reg, 'batch_1')
  assert.equal(reg.records[0]!.state, 'completed')
  assert.equal((await submitBatchOnce(client, reg, items(5), { formats: ['markdown'] })).reused, true, 'a completed batch is reused, not re-run')
  // A different format is a different batch.
  assert.equal((await submitBatchOnce(client, reg, items(5), { formats: ['html'] })).reused, false)
  // A definite refusal marks the attempt failed, so a retry is allowed.
  const reg2 = new MemoryBatchRegistry()
  const bad = make(async () => new Response('{}', { status: 400 }))
  await assert.rejects(submitBatchOnce(bad.client, reg2, items(2, 'q')))
  assert.equal(reg2.records[0]!.state, 'failed')
  const good = make(async () => ok({ id: 'batch_ok', status: 'in_progress' }))
  assert.equal((await submitBatchOnce(good.client, reg2, items(2, 'q'))).record.id, 'batch_ok')
  assert.ok(calls.filter((c) => c.startsWith('POST')).length === 2)
})

test('resolving an unknown submission needs a named person; "not found" releases the URLs', async () => {
  const reg = new MemoryBatchRegistry()
  const { client } = make(async () => new Response('', { status: 502 }))
  await assert.rejects(submitBatchOnce(client, reg, items(2)))
  assert.equal(reg.records[0]!.state, 'unknown')
  assert.throws(() => resolveUnknown(reg, reg.records[0]!.key, { notFound: true }, ' '))
  resolveUnknown(reg, reg.records[0]!.key, { notFound: true }, 'Rashmi')
  assert.equal(reg.records[0]!.state, 'failed')
})

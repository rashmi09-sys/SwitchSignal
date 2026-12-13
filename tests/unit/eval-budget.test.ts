// Public judge-testing budget: a shared ceiling that concurrent requests cannot overspend, one run at a
// time, no repeated inputs, a per-visitor daily limit, and conservative settlement of unknown outcomes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { EVAL_PER_RUN, EVAL_TOTAL, MemoryLedgerStore, reserve, settle, status } from '../../web/lib/eval-budget.ts'
import { modeInfo } from '../../web/lib/mode.ts'

const isErr = (r: object): r is { error: string } => 'error' in r

test('eval budget: reserve, settle to the actual spend, and report what is left', async () => {
  const s = new MemoryLedgerStore()
  const r = await reserve(s, 'research', 'acme.com', '1.1.1.1', 10)
  assert.ok(!isErr(r))
  assert.equal((await status(s)).remaining, EVAL_TOTAL - 10)
  assert.equal((await status(s)).busy, true)
  await settle(s, r.key, 7, true, 'done')
  const st = await status(s)
  assert.equal(st.remaining, EVAL_TOTAL - 7)
  assert.equal(st.busy, false)
})

test('eval budget: an unknown outcome keeps the whole reservation; real charges are recorded in full', async () => {
  const s = new MemoryLedgerStore()
  const a = await reserve(s, 'research', 'a.com', '1.1.1.1', 10)
  assert.ok(!isErr(a))
  await settle(s, a.key, null, false, 'error')
  assert.equal((await status(s)).spent, 10)
  const b = await reserve(s, 'research', 'b.com', '1.1.1.2', 10)
  assert.ok(!isErr(b))
  await settle(s, b.key, 15, true, 'x')
  assert.equal((await status(s)).spent, 25, 'a charge above the reservation is recorded in full')
})

test('eval budget: one run at a time, no duplicates, per-visitor limit, per-run cap', async () => {
  const s = new MemoryLedgerStore()
  const a = await reserve(s, 'research', 'a.com', '9.9.9.9', 10)
  assert.ok(!isErr(a))
  assert.match((await reserve(s, 'research', 'b.com', '8.8.8.8', 10) as { error: string }).error, /in progress/)
  await settle(s, a.key, 5, true, 'ok')
  assert.match((await reserve(s, 'research', ' A.com ', '8.8.8.8', 10) as { error: string }).error, /already run/)
  for (const d of ['b.com', 'c.com']) {
    const r = await reserve(s, 'research', d, '9.9.9.9', 10)
    assert.ok(!isErr(r)); await settle(s, r.key, 5, true, 'ok')
  }
  assert.match((await reserve(s, 'research', 'd.com', '9.9.9.9', 10) as { error: string }).error, /per visitor/)
  assert.match((await reserve(s, 'research', 'e.com', '7.7.7.7', EVAL_PER_RUN + 1) as { error: string }).error, /at most/)
})

test('eval budget: parallel requests can never push the total past the ceiling', async () => {
  const s = new MemoryLedgerStore()
  // Fill to 295 with settled runs, then race 20 requests for the last 5 credits.
  for (let i = 0; i < 59; i++) {
    const r = await reserve(s, 'research', `f${i}.com`, `10.0.0.${i}`, 5)
    assert.ok(!isErr(r)); await settle(s, r.key, 5, true, 'ok')
  }
  const results = await Promise.all(Array.from({ length: 20 }, (_, i) => reserve(s, 'research', `race${i}.com`, `11.0.0.${i}`, 10)))
  assert.equal(results.filter((r) => !isErr(r)).length, 0)
  assert.ok((await status(s)).spent <= EVAL_TOTAL)
  const last = await Promise.all(Array.from({ length: 10 }, (_, i) => reserve(s, 'discover', `q${i}`, `12.0.0.${i}`, 5)))
  assert.equal(last.filter((r) => !isErr(r)).length, 1)
  assert.equal((await status(s)).remaining, 0)
})

test('eval mode needs the switch, the Olostep key and the Blob token; never the key in the output', () => {
  assert.equal(modeInfo({ SWITCHSIGNAL_EVAL: 'on', OLOSTEP_API_KEY: 'k' } as NodeJS.ProcessEnv).evaluation, false)
  const m = modeInfo({ SWITCHSIGNAL_EVAL: 'on', OLOSTEP_API_KEY: 'secret-key-value', BLOB_READ_WRITE_TOKEN: 't' } as NodeJS.ProcessEnv)
  assert.equal(m.evaluation, true)
  assert.equal(m.mode, 'live')
  assert.ok(m.budget.maxPerProspect <= EVAL_PER_RUN)
  assert.ok(!JSON.stringify(m).includes('secret-key-value'))
  assert.equal(modeInfo({} as NodeJS.ProcessEnv).evaluation, false)
})

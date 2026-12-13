// Live results in the web app (Phase 4, section 17). A live run over a MOCKED transport (replayed synthetic
// sites, no network, no credits) is stored exactly as /api/research stores it, then read back through the
// web data layer. Shows the wiring and labelling, not that real Olostep calls behave the same way.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { OlostepClient } from '../../src/lib/olostep/client.ts'
import { replayFetcher } from '../../src/lib/olostep/replay.ts'
import { CreditLedger } from '../../src/lib/credits/ledger.ts'
import { FileStore } from '../../src/lib/storage/store.ts'
import { makeProspect, runProspect } from '../../src/lib/pipeline/prospect.ts'
import { LIVE_PREFIX, isLiveRun, liveCredits, liveEntries, liveProofPage, liveRuns } from '../../web/lib/live.ts'
import { SAMPLE_CATALOGS, SAMPLE_JOB_BOARDS, SYNTHETIC } from '../helpers/sites.ts'

async function liveRun(dir: string) {
  const store = new FileStore(dir)
  const ledger = new CreditLedger({ maxPerRun: 8, maxPerProspect: 8 }, (e) => store.appendCreditEvent(e))
  const client = new OlostepClient({ apiKey: 'mock', ledger, runId: 'web_test', fetcher: replayFetcher(SYNTHETIC), sleep: async () => {} })
  const p = makeProspect('https://agentdocs.test/', 'web: live research')
  if ('error' in p) throw new Error(p.error)
  const o = await runProspect(p, { client, store, llm: null, selection: { sampleJobBoards: SAMPLE_JOB_BOARDS, sampleCatalogs: SAMPLE_CATALOGS }, now: () => new Date('2026-12-13T02:00:00Z') })
  return { o, ledger }
}

test('web live: a stored live run comes back through the same entry contract, labelled live', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ss-live-'))
  const { o, ledger } = await liveRun(dir)
  const entries = liveEntries(dir)
  assert.equal(entries.length, 1)
  const e = entries[0]!
  assert.equal(e.runId, LIVE_PREFIX + o.id)
  assert.ok(isLiveRun(e.runId))
  assert.equal(e.opportunity.state, o.state)
  assert.equal(e.view.id, o.id, 'view built by the same contract as captured entries')
  assert.equal(e.opportunity.prospect.domain, 'agentdocs.test')
  const runs = liveRuns(dir)
  assert.equal(runs[0]!.kind, 'live')
  assert.equal(runs[0]!.label, 'Live run')
  assert.equal(runs[0]!.capturedAt, o.history.at(-1)!.at)
  const credits = liveCredits(dir)!
  assert.equal(credits.reported, ledger.summary().actual, 'live credits come from the ledger written during the run')
  assert.ok(credits.calls > 0)
})

test('web live: no live data means no live entries, never a captured stand-in', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ss-live-empty-'))
  assert.deepEqual(liveEntries(dir), [])
  assert.deepEqual(liveRuns(dir), [])
  assert.equal(liveCredits(dir), null)
  assert.deepEqual(liveEntries(join(dir, 'missing')), [])
})

test('web live: a corrupt record is skipped, not shown', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ss-live-bad-'))
  await liveRun(dir)
  writeFileSync(join(dir, 'opportunities', 'broken.json'), '{not json')
  writeFileSync(join(dir, 'opportunities', 'empty.json'), '{}')
  assert.equal(liveEntries(dir).length, 1)
})

test('web live: a live proof page is served only as a draft, and bad tokens never touch the disk', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ss-live-proof-'))
  const { o } = await liveRun(dir)
  assert.ok(o.proofPageToken, 'the mocked run produced a proof page')
  const page = liveProofPage(o.proofPageToken!, dir)!
  assert.equal(page.token, o.proofPageToken)
  assert.equal(page.status, 'draft', 'private until a person approves it')
  assert.equal(page.opportunityId, o.id)
  assert.equal(liveProofPage('../../etc/passwd', dir), undefined)
  assert.equal(liveProofPage('short', dir), undefined)
  assert.equal(liveProofPage('a'.repeat(32), dir), undefined)
})

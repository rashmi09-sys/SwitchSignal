// Stage logic for competitor signals: pain, fit, identity and readiness are separate questions.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { categorize, stageSignal } from '../../src/lib/signals/stages.ts'

const m = JSON.parse(readFileSync('web/data/snapshot.json', 'utf8')).modeA
const byUrl = new Map(m.signals.map((x: { issue: { url: string } }) => [x.issue.url, x]))
function all() {
  return m.screened.map((s: { url: string; title: string; examined: boolean; reason: string | null }) => {
    const x = byUrl.get(s.url) as { selfHosted: boolean; linkedFixes: string[]; company: { name: string | null }; retest: { outcome: string } } | undefined
    return stageSignal({ title: s.title, url: s.url, selfHosted: x?.selfHosted, linkedFixes: x?.linkedFixes, companyName: x?.company.name ?? null, retestOutcome: x?.retest.outcome ?? null, screenedReason: s.examined ? null : s.reason })
  })
}

test('reprocessing all 161 saved signals: honest counts, no company invented, zero outreach-ready', () => {
  const out = all()
  assert.equal(out.length, 161)
  const c = Object.fromEntries(['dismissed', 'research_needed', 'opportunity', 'outreach_ready'].map((k) => [k, out.filter((o: { stage: string }) => o.stage === k).length]))
  assert.deepEqual(c, { dismissed: 146, research_needed: 15, opportunity: 0, outreach_ready: 0 })
})

test('classification: a 5-second sitemap idle is performance, not pricing; a creditsUsed field is not a pricing complaint', () => {
  assert.deepEqual(categorize('[Bug]: AsyncUrlSeeder.urls() always idles ~5 s after the last sitemap URL'), ['Performance'])
  assert.ok(!categorize('[Bug] `GET /v2/agent/{id}` sometimes has no `creditsUsed` on the first completed poll').includes('Pricing'))
  assert.ok(categorize('402 Payment Required despite available token balance').includes('Pricing'))
  assert.deepEqual(categorize('We are switching to another provider, any alternative to this?').slice(0, 1), ['Explicit switching intent'])
})

test('stages: identity moves research_needed to opportunity, a verified test to outreach_ready; switching intent only raises priority', () => {
  const base = { title: 'PDF scrape returns only page headers', url: 'https://github.com/x/y/issues/1' }
  assert.equal(stageSignal(base).stage, 'research_needed')
  assert.equal(stageSignal({ ...base, companyName: 'Acme' }).stage, 'opportunity')
  assert.equal(stageSignal({ ...base, companyName: 'Acme', retestOutcome: 'OLOSTEP_SUCCEEDED' }).stage, 'outreach_ready')
  assert.equal(stageSignal({ ...base, title: 'PDF scrape returns only headers, we are switching to another provider' }).priority, 'high')
  assert.equal(stageSignal({ ...base, selfHosted: true, linkedFixes: ['https://github.com/x/y/pull/2'] }).stage, 'dismissed')
  assert.equal(stageSignal({ ...base, title: 'firecrawl_scrape: structuredContent fails outputSchema' }).stage, 'dismissed')
})

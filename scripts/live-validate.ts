// Direct REST validation of SwitchSignal against the live Olostep API. Run on a machine that can reach
// api.olostep.com, with your own key in the environment. Every paid call goes through the app's own
// OlostepClient and CreditLedger: estimated, reserved and refused before it would exceed the ceiling.
//
//   OLOSTEP_API_KEY=... LIVE_CONFIRM=yes npm run live:validate
//
// Optional: LIVE_QUERY (default below), LIVE_PROSPECTS (1..3, default 1), LIVE_MAX_CREDITS (default 40, max 100),
// SWITCHSIGNAL_DATA_DIR (default web/.data/live: the web app reads results from there, labelled Live run).
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OlostepClient } from '../src/lib/olostep/client.ts'
import { CreditLedger } from '../src/lib/credits/ledger.ts'
import { FileStore } from '../src/lib/storage/store.ts'
import { makeProspect, runProspect } from '../src/lib/pipeline/prospect.ts'
import { selectionConfigFromEnv } from '../src/lib/research/company.ts'
import { relevanceConfigFromEnv } from '../src/lib/research/relevance.ts'
import { discoverCompanies } from '../src/lib/discovery/web.ts'

const HARD_CEILING = 100
const env = process.env
if (!env.OLOSTEP_API_KEY?.trim()) throw new Error('Set OLOSTEP_API_KEY in your environment (never in a file you commit).')
if (env.LIVE_CONFIRM !== 'yes') throw new Error('Set LIVE_CONFIRM=yes to approve spending real Olostep credits.')
const max = Math.min(Number(env.LIVE_MAX_CREDITS) || 40, HARD_CEILING)
const prospects = Math.max(1, Math.min(Number(env.LIVE_PROSPECTS) || 1, 3))
const query = env.LIVE_QUERY || 'AI voice agent companies serving dental clinics'
const dir = env.SWITCHSIGNAL_DATA_DIR || join('web', '.data', 'live')
mkdirSync(dir, { recursive: true })

const store = new FileStore(dir)
const ledger = new CreditLedger({ maxPerRun: max, maxPerProspect: 10 }, (e) => store.appendCreditEvent(e))
const client = new OlostepClient({ apiKey: env.OLOSTEP_API_KEY, baseUrl: env.OLOSTEP_BASE_URL || undefined, ledger, runId: 'validate_' + Date.now().toString(36) })
const log = (s: string) => console.log(s)

const before = await client.creditsInfo()
log(`1. Balance before (free check): ${before.credits}`)

const found = await discoverCompanies(client, query, { limit: 20, exclude: ['rezora.io', 'sisyphuslabs.ai', 'meetluminary.ai', 'opsis.app', 'vexoai.com'] })
log(`2. Search "${query}": ${JSON.stringify(found.stats)}`)
for (const c of found.candidates) log(`   - ${c.domain}  ${c.title ?? ''}`)

const results: Array<Record<string, unknown>> = []
for (const c of found.candidates.slice(0, prospects)) {
  const p = makeProspect(c.website, `live search: ${query}`)
  if ('error' in p) { results.push({ domain: c.domain, error: p.error }); continue }
  try {
    const o = await runProspect(p, { client, store, llm: null, selection: selectionConfigFromEnv(), customerSites: relevanceConfigFromEnv().customerSites })
    results.push({ domain: c.domain, state: o.state, technical: o.assessment?.technicalProof.status, relevance: o.assessment?.businessRelevance.level, intent: o.assessment?.buyingIntent.level, drafts: o.outreach?.drafts.length ?? 0, why: o.rejection?.explanation ?? o.proof?.summary ?? null })
    log(`3. Researched ${c.domain}: ${o.state}${o.rejection ? ` (${o.rejection.explanation})` : ''}`)
  } catch (e) {
    results.push({ domain: c.domain, error: e instanceof Error ? e.message : String(e) })
    log(`3. ${c.domain} stopped: ${e instanceof Error ? e.message : e}`)
    break
  }
}

const after = await client.creditsInfo()
const s = ledger.summary()
const report = { at: new Date().toISOString(), query, ceiling: max, balanceBefore: before.credits, balanceAfter: after.credits, balanceDelta: before.credits - after.credits, ledger: s, discovery: found.stats, candidates: found.candidates.map((c) => c.domain), results }
writeFileSync(join(dir, `validation-${Date.now()}.json`), JSON.stringify(report, null, 2))
log(`4. Balance after: ${after.credits} (spent ${before.credits - after.credits}; ledger: ${s.actual} reported, ${s.estimatedUnreported} estimated, ${s.ambiguousCalls} possibly billed)`)
log(`   Report and live records saved in ${dir}. Start the web app to see them labelled Live run.`)

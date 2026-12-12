#!/usr/bin/env node
import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CreditLedger, budgetFromEnv, summarize } from './lib/credits/ledger.ts'
import { OlostepClient, type Fetcher } from './lib/olostep/client.ts'
import { loadFixtures, replayFetcher } from './lib/olostep/replay.ts'
import { FileCache } from './lib/storage/cache.ts'
import { FileStore } from './lib/storage/store.ts'
import { llmFromEnv } from './lib/llm/provider.ts'
import { selectionConfigFromEnv } from './lib/research/company.ts'
import { estimateProspectCredits, makeProspect, runProspect } from './lib/pipeline/prospect.ts'
import { importCsv, queueMetrics, rankedQueue, runQueue } from './lib/jobs/queue.ts'
import { approve, exportData, revoke } from './lib/proof/page.ts'
import type { Opportunity } from './types/index.ts'
import { runModeA } from './lib/signals/modeA.ts'
import { FileBatchRegistry, refreshBatch, resolveUnknown } from './lib/olostep/batches.ts'
import { relevanceConfigFromEnv } from './lib/research/relevance.ts'

const HELP = `SwitchSignal CLI. Prove it before you pitch it.

  credits                             Show remaining Olostep credits (live, free)
  estimate                            Worst-case credits per prospect, before running
  prospect <url> [--replay <dir>] [--allow-fixture] [--customer-site "<vertical>=<root>|<page>..."] [--allow-weak-proof]
                                      Research one prospect, judge business relevance, run the most
                                      relevant proof, verify, draft outreach. Stops before spending when
                                      the relevant proof needs a customer site you have not supplied.
  queue import <file.csv> --source <label>
  queue run [--limit N] [--replay <dir>]
  queue report [--json]               Ranked queue and metrics from stored records only
  competitors github <owner/repo> [--query "words"] [--max N] [--replay <dir>]
                                      Mode A: find public complaint signals, re-test, qualify
  proof approve <token> --by <name>   Mark a proof page shareable (nothing is sent)
  proof revoke <token>
  proof export <token> --format json|csv [--out file]
  batch list                          Batches submitted from this machine and their last known state
  batch status <batch_id>             Refresh one batch from Olostep (GET, free)
  batch resolve <key> --found <batch_id> --by <name>
  batch resolve <key> --not-found --by <name>
                                      Settle a submission whose outcome was unknown (connection lost),
                                      after checking Developer > Logs. Until then its URLs are blocked.

Spending: live calls need OLOSTEP_API_KEY. Limits come from SWITCHSIGNAL_MAX_CREDITS_PER_RUN
and SWITCHSIGNAL_MAX_CREDITS_PER_PROSPECT. --replay serves saved responses and spends nothing.`

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}

function setup(args: string[]) {
  const replay = flag(args, '--replay')
  // Replay runs never share storage with live runs, so synthetic numbers cannot leak into real metrics.
  const dataDir = (process.env.SWITCHSIGNAL_DATA_DIR || 'data') + (replay ? '-replay' : '')
  const store = new FileStore(dataDir)
  const ledger = new CreditLedger(budgetFromEnv(), (e) => store.appendCreditEvent(e))
  const fetcher: Fetcher | undefined = replay ? replayFetcher(loadFixtures(replay)) : undefined
  const client = new OlostepClient({
    apiKey: replay ? 'replay' : process.env.OLOSTEP_API_KEY,
    baseUrl: process.env.OLOSTEP_BASE_URL || undefined,
    ledger,
    runId: 'run_' + randomUUID().slice(0, 8),
    cache: replay ? null : new FileCache(join(dataDir, '..', '.cache', 'olostep'), Number(process.env.SWITCHSIGNAL_CACHE_TTL_SECONDS ?? 86400)),
    fetcher,
  })
  if (replay) console.error(`[replay] Serving saved responses from ${replay}. No credits are spent and results are not live evidence.`)
  const customerSites = relevanceConfigFromEnv().customerSites
  const cs = flag(args, '--customer-site')
  if (cs) {
    const i = cs.indexOf('=')
    const v = i > 0 ? cs.slice(0, i).trim().toLowerCase() : ''
    const urls = i > 0 ? cs.slice(i + 1).split('|').map((x) => x.trim()).filter(Boolean) : []
    if (!v || !urls.length) throw new Error('--customer-site needs "<vertical>=<root url>[|<page url>...]", e.g. "real estate=https://example-brokerage.com/"')
    // A site given on the command line replaces any configured for that vertical.
    customerSites[v] = urls
  }
  const batches = new FileBatchRegistry(join(dataDir, 'batches.json'))
  return { dataDir, store, client, ledger, batches, deps: { client, store, llm: llmFromEnv(), selection: selectionConfigFromEnv(), allowTestFixtures: args.includes('--allow-fixture'), customerSites, allowWeakProof: args.includes('--allow-weak-proof') } }
}

function printOpportunity(o: Opportunity) {
  console.log(`\n${o.prospect.domain}  ->  ${o.state}`)
  for (const h of o.history) console.log(`  ${h.at.slice(11, 19)}  ${h.state.padEnd(22)} ${h.note}`)
  if (o.proof) {
    console.log(`\n  Proof: ${o.proof.recipe} ${o.proof.status}. ${o.proof.summary}`)
    for (const c of o.proof.checks) console.log(`   ${c.passed ? 'PASS' : 'FAIL'}  ${c.id}: ${c.detail}`)
    for (const d of o.proof.droppedRows.slice(0, 5)) console.log(`   dropped row ${d.row}: ${d.check}, ${d.detail}`)
    for (const r of o.proof.rows.slice(0, 3)) console.log('   row', JSON.stringify(r).slice(0, 220))
  }
  if (o.assessment) {
    const a = o.assessment
    console.log(`\n  Technical proof:   ${a.technicalProof.status}. ${a.technicalProof.summary}`)
    console.log(`  Business relevance: ${a.businessRelevance.level} (${a.businessRelevance.segment}). ${a.businessRelevance.why}`)
    if (a.businessRelevance.chosen?.needs) console.log(`    Needs: ${a.businessRelevance.chosen.needs}`)
    console.log(`  Buying intent:     ${a.buyingIntent.level}. ${a.buyingIntent.note}`)
  }
  if (o.rejection) console.log(`\n  Not pursued: ${o.rejection.explanation}`)
  if (o.outreach?.eligible) {
    const e = o.outreach.drafts[0]!
    console.log(`\n  Draft (${e.method}, needs human approval):\n  Subject: ${e.subject}\n  ${e.body.replace(/\n/g, '\n  ')}`)
    for (const c of e.validation) console.log(`   ${c.passed ? 'PASS' : 'FAIL'}  ${c.id}: ${c.detail}`)
  }
  if (o.proofPageToken) console.log(`\n  Proof page (draft, not public): /proof/${o.proofPageToken}`)
  if (o.score) console.log(`  Score ${o.score.total} (eligible: ${o.score.eligible})`)
}

function printCredits(events: ReturnType<CreditLedger['summary']>, replay = false) {
  console.log(`\n  Credits${replay ? ' (REPLAY: numbers come from saved fixtures, nothing was spent)' : ''}: ${events.actual} reported by ${replay ? 'the replayed responses' : 'Olostep'}, ${events.estimatedUnreported} estimated (not reported), ${events.unknownCalls} calls with unknown cost, ${events.ambiguousCalls} possibly billed (ambiguous), ${events.cacheHits} cache hits. Complete: ${events.complete}`)
}

async function main(argv: string[]) {
  const [cmd, sub, ...rest] = argv
  if (!cmd || cmd === 'help' || cmd === '--help') return console.log(HELP)

  if (cmd === 'estimate') {
    for (const [k, v] of Object.entries(estimateProspectCredits())) console.log(`${k.padEnd(10)} ${v.credits}  ${v.basis}`)
    return console.log('Worst case per prospect: research + the largest recipe = 7 credits (estimate, not measured).')
  }

  if (cmd === 'credits') {
    const { client } = setup([])
    const info = await client.creditsInfo()
    return console.log(JSON.stringify({ credits: info.credits, allow_usage: info.allow_usage, breakdown: info.breakdown }, null, 2))
  }

  if (cmd === 'prospect') {
    const args = [sub ?? '', ...rest]
    const { deps, ledger } = setup(args)
    const p = makeProspect(args[0]!, 'cli')
    if ('error' in p) throw new Error(p.error)
    const o = await runProspect(p, deps)
    printOpportunity(o)
    printCredits(ledger.summary(), !!flag(args, '--replay'))
    return
  }

  if (cmd === 'queue' && sub === 'import') {
    const file = rest[0]
    const source = flag(rest, '--source')
    if (!file || !source) throw new Error('Usage: queue import <file.csv> --source <label>')
    const { store } = setup(rest)
    const r = importCsv(store, readFileSync(file, 'utf8'), `${source} (${file})`)
    return console.log(JSON.stringify(r, null, 2))
  }

  if (cmd === 'queue' && sub === 'run') {
    const { deps, ledger } = setup(rest)
    const limit = Number(flag(rest, '--limit') ?? 5)
    const r = await runQueue(deps, limit, (e, i) => console.log(`${i}. ${e.prospect.domain}: ${e.status}. ${e.note ?? ''}`))
    if (r.stoppedReason) console.log(`Stopped: ${r.stoppedReason}`)
    printCredits(ledger.summary(), !!flag(rest, '--replay'))
    return
  }

  if (cmd === 'queue' && sub === 'report') {
    const { store } = setup(rest)
    const m = queueMetrics(store)
    const ranked = rankedQueue(store)
    if (rest.includes('--json')) return console.log(JSON.stringify({ metrics: m, ranked: ranked.map((o) => ({ domain: o.prospect.domain, state: o.state, score: o.score, explanation: o.explanation, proofPageToken: o.proofPageToken })) }, null, 2))
    console.log(JSON.stringify(m, null, 2))
    ranked.forEach((o, i) => console.log(`${String(i + 1).padStart(2)}. ${o.score?.eligible ? 'READY ' : '      '}${o.prospect.domain.padEnd(30)} ${o.state.padEnd(22)} score ${o.score?.total ?? '-'}  ${o.rejection?.explanation ?? o.proof?.summary ?? ''}`))
    return
  }

  if (cmd === 'competitors' && sub === 'github') {
    const repo = rest[0]
    if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Usage: competitors github <owner/repo>')
    const { client, ledger, dataDir } = setup(rest)
    const run = await runModeA({ client, repo, query: flag(rest, '--query') ?? '', maxIssues: Number(flag(rest, '--max') ?? 3) })
    const out = join(dataDir, `modeA-${repo.replace('/', '-')}-${run.startedAt.slice(0, 19).replace(/:/g, '')}.json`)
    writeFileSync(out, JSON.stringify(run, null, 2))
    console.log(`${run.totalMatching ?? '?'} open issues match. Examined ${run.counts.examined}: ${run.counts.qualified} qualified, ${run.counts.reviewOnly} for review, ${run.counts.rejected} rejected. ${run.counts.proofsRun} re-tests run.`)
    for (const r of run.examined) {
      console.log(`\n#${r.issue.number} ${r.issue.title}\n  ${r.decision}  ${r.signal?.category ?? ''}  author ${r.issue.author}  updated ${r.issue.updatedAt?.slice(0, 10) ?? '?'}`)
      console.log(r.test?.ourTest ? `  Re-test: ${r.test.outcome}. ${r.test.observedResult}` : '  Re-test: not run')
      for (const why of r.reasons) console.log(`  - ${why}`)
    }
    for (const n of run.notes) console.log(`Note: ${n}`)
    printCredits(ledger.summary(), !!flag(rest, '--replay'))
    return console.log(`\nFull record: ${out}`)
  }

  if (cmd === 'batch') {
    const { batches, client } = setup(rest)
    if (sub === 'list') {
      for (const r of batches.all()) console.log(`${r.state.padEnd(12)} ${(r.id ?? '(no id)').padEnd(22)} ${String(r.urls.length).padStart(3)} urls  key ${r.key.slice(0, 12)}  created ${r.createdAt}${r.note ? '  ' + r.note : ''}`)
      return
    }
    if (sub === 'status') {
      const id = rest[0]
      if (!id) throw new Error('Usage: batch status <batch_id>')
      const r = await refreshBatch(client, batches, id)
      return console.log(JSON.stringify(r, null, 2))
    }
    if (sub === 'resolve') {
      const key = rest[0]
      const by = flag(rest, '--by')
      const found = flag(rest, '--found')
      if (!key || !by || (!found && !rest.includes('--not-found'))) throw new Error('Usage: batch resolve <key> (--found <batch_id> | --not-found) --by <name>')
      const full = batches.all().find((r) => r.key.startsWith(key))
      if (!full) throw new Error('No batch record with that key')
      return console.log(JSON.stringify(resolveUnknown(batches, full.key, found ? { batchId: found } : { notFound: true }, by), null, 2))
    }
  }

  if (cmd === 'proof') {
    const token = rest[0]
    if (!token) throw new Error('Missing token')
    const { store } = setup(rest)
    const page = store.getProofPage(token)
    if (!page) throw new Error('No proof page with that token')
    if (sub === 'approve') {
      const by = flag(rest, '--by')
      if (!by) throw new Error('Approval requires --by <name>')
      store.saveProofPage(approve(page, by))
      return console.log(`Approved by ${by}. The page may now be served. Nothing has been sent to anyone.`)
    }
    if (sub === 'revoke') {
      store.saveProofPage(revoke(page))
      return console.log('Revoked. The page will no longer be served.')
    }
    if (sub === 'export') {
      const o = store.getOpportunity(page.opportunityId)
      if (!o) throw new Error('Opportunity not found')
      const format = flag(rest, '--format') === 'csv' ? 'csv' : 'json'
      const out = exportData(o, format)
      const file = flag(rest, '--out')
      if (file) writeFileSync(file, out)
      else process.stdout.write(out)
      return
    }
  }
  console.log(HELP)
  process.exitCode = 1
}

main(process.argv.slice(2)).catch((e) => {
  console.error(`Error: ${e instanceof Error ? e.message : String(e)}`)
  process.exitCode = 1
})

export { summarize }

// Server-only. Live research results written by /api/research (FileStore in SWITCHSIGNAL_DATA_DIR).
// They flow through the same OpportunityEntry contract as captured data, always labelled "Live",
// and are never mixed into captured runs or used as a fallback for them.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Opportunity } from '../../src/types/index.ts'
import { toOpportunityView, type OpportunityView } from '../../src/lib/api/contracts.ts'

// Structurally the same as OpportunityEntry and RunInfo in ./snapshot (kept local so the engine's tests can import this file).
export interface LiveEntry {
  key: string
  runId: string
  opportunity: Opportunity
  view: OpportunityView
}
export interface LiveRunInfo {
  id: string
  label: string
  kind: 'live'
  capturedAt: string
  description: string
  selectionRule: null
}

export const LIVE_PREFIX = 'live:'

export function liveDataDir(env: NodeJS.ProcessEnv = process.env): string {
  // Vercel's deployment folder is read-only; /tmp is writable but per-instance, so live results are also returned inline.
  return env.SWITCHSIGNAL_DATA_DIR || (env.VERCEL ? '/tmp/switchsignal-live' : join(/* turbopackIgnore: true */ process.cwd(), '.data', 'live'))
}

export const isLiveRun = (runId: string) => runId.startsWith(LIVE_PREFIX)

function finishedAt(o: Opportunity): string {
  return o.history.at(-1)?.at ?? new Date(0).toISOString()
}

/** Reads stored live opportunities. Missing or unreadable files are skipped, never replaced with captured data. */
export function readLiveOpportunities(dir = liveDataDir()): Opportunity[] {
  const d = join(/* turbopackIgnore: true */ dir, 'opportunities')
  if (!existsSync(d)) return []
  const out: Opportunity[] = []
  for (const f of readdirSync(d)) {
    if (!f.endsWith('.json')) continue
    try {
      const o = JSON.parse(readFileSync(join(/* turbopackIgnore: true */ d, f), 'utf8')) as Opportunity
      if (o && typeof o.id === 'string' && o.prospect?.domain) out.push(o)
    } catch {
      /* skip a corrupt record; it is not shown */
    }
  }
  return out
}

export function liveEntries(dir = liveDataDir()): LiveEntry[] {
  return readLiveOpportunities(dir).map((o) => ({ key: LIVE_PREFIX + o.id, runId: LIVE_PREFIX + o.id, opportunity: o, view: toOpportunityView(o) }))
}

export function liveRuns(dir = liveDataDir()): LiveRunInfo[] {
  return readLiveOpportunities(dir).map((o) => ({
    id: LIVE_PREFIX + o.id,
    label: 'Live run',
    kind: 'live',
    capturedAt: finishedAt(o),
    description: 'Run live through Olostep from this console. Stored on this server; not part of the saved captures.',
    selectionRule: null,
  }))
}

export interface LiveCreditSummary {
  calls: number
  reported: number
  unreported: number
  refused: number
  lastAt: string | null
}

/** The live credit ledger written by this server. Only what Olostep reported counts as actual. */
export function liveCredits(dir = liveDataDir()): LiveCreditSummary | null {
  const f = join(/* turbopackIgnore: true */ dir, 'credits.jsonl')
  if (!existsSync(f)) return null
  const events = readFileSync(f, 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l) as import('../../src/types/index.ts').CreditEvent]
      } catch {
        return []
      }
    })
  if (events.length === 0) return null
  return {
    calls: events.length,
    reported: events.reduce((n, e) => n + (e.actualCredits ?? 0), 0),
    unreported: events.filter((e) => e.actualCredits === null && e.status !== 'refused_by_budget').length,
    refused: events.filter((e) => e.status === 'refused_by_budget').length,
    lastAt: events.at(-1)?.requestedAt ?? null,
  }
}

/**
 * A proof page written by a live run (FileStore `proofs/`). Tokens are validated before any file access.
 * The engine stores pages as drafts; sharing state is applied on top by lib/proof-state, so a live page is
 * private until a person approves it, exactly like a captured one.
 */
export function liveProofPage(token: string, dir = liveDataDir()): import('../../src/types/index.ts').ProofPage | undefined {
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(token)) return undefined
  const f = join(/* turbopackIgnore: true */ dir, 'proofs', token + '.json')
  if (!existsSync(f)) return undefined
  try {
    const p = JSON.parse(readFileSync(f, 'utf8')) as import('../../src/types/index.ts').ProofPage
    if (p.token !== token) return undefined
    return { ...p, status: 'draft', approvedBy: null, approvedAt: null, revokedAt: null }
  } catch {
    return undefined
  }
}

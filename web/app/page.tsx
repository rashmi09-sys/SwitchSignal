import type { Metadata } from 'next'
import { snapshot } from '@/lib/snapshot'
import { modeInfo } from '@/lib/mode'
import { allEntries, latestEntries, prospectRows, STATE_LABEL } from '@/lib/data'
import { buildBoard } from '@/lib/board'
import { liveRuns } from '@/lib/live'
import { SkyHome, type SkyData } from '@/components/sky/sky-home'
import { formatDate } from '@/lib/utils'
import { founderVariations } from '../../src/lib/outreach/generate.ts'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'SwitchSignal' }

/** The agent home: one search field, five shortcuts, everything built from engine records. */
export default function Home() {
  const mode = modeInfo()
  const rows = prospectRows()
  const board = buildBoard('latest', 'Latest result per company', latestEntries())
  const ready = board.companies.find((c) => c.outcome === 'ready' && c.demo)
  const readyEntry = ready ? allEntries().find((e) => e.key === ready.key) : undefined
  const cold = readyEntry?.opportunity.outreach?.drafts.find((d) => d.channel === 'cold_email') ?? null
  const founder = readyEntry?.opportunity.outreach?.eligible && readyEntry.opportunity.proof ? founderVariations(readyEntry.opportunity) : null
  const byDomain = Object.fromEntries(rows.map((r) => [r.domain, r]))
  const dir = snapshot.directory
  const runs = [...snapshot.runs, ...liveRuns()]

  const data: SkyData = {
    mode: mode.mode,
    modeReason: mode.reason,
    searchCredits: 5,
    researchCredits: 7,
    budget: { maxPerRun: mode.budget.maxPerRun, maxPerProspect: mode.budget.maxPerProspect },
    directory: {
      source: dir?.source ?? 'Saved directory',
      capturedAt: dir ? formatDate(dir.capturedAt) : '',
      rows: (dir?.rows ?? []).map((r) => {
        const p = r.domain ? byDomain[r.domain] : undefined
        return {
          name: r.name,
          domain: r.domain,
          website: r.website,
          oneLiner: r.oneLiner,
          status: r.status,
          ycUrl: r.ycUrl,
          researched: p ? { state: STATE_LABEL[p.state] ?? p.state, verified: p.technical === 'VERIFIED', intent: p.intent } : null,
        }
      }),
    },
    signals: {
      listed: snapshot.modeA.listed,
      pain: snapshot.modeA.signals.filter((s) => s.assessment.buyingIntent.level !== 'none').length,
      qualified: snapshot.modeA.counts.qualified,
      items: snapshot.modeA.signals.map((s) => ({ title: s.issue.title, url: s.issue.url, action: s.action ?? '' })),
    },
    prospects: board.companies.map((c) => ({ name: c.name, domain: c.domain, outcome: c.outcome, label: c.stateLabel, rows: c.rows, live: c.runId.startsWith('live:'), demo: !!c.demo })),
    proof: ready?.demo
      ? { company: ready.name, run: ready.runId, token: ready.proofToken, answers: [...ready.demo.answers, ready.demo.unsupported], notice: 'The Goodhart Group is an independent example.' }
      : null,
    email:
      cold && ready
        ? {
            company: ready.name,
            domain: ready.domain,
            subject: cold.subject,
            body: cold.body,
            subjects: founder?.subjects.map((x) => ({ angle: x.angle, text: x.text })) ?? [],
            variations: (founder?.variations ?? []).map((v) => ({ label: v.label, channel: v.channel, subject: v.subject, body: v.body, passed: v.validation.every((c) => c.passed), checks: v.validation.map((c) => c.detail) })),
          }
        : null,
    history: runs.map((r) => {
      const es = allEntries().filter((e) => e.runId === r.id)
      return { id: r.id, label: r.label, date: formatDate(r.capturedAt), live: r.kind === 'live', summary: `${es.length} ${es.length === 1 ? 'company' : 'companies'} · ${es.filter((e) => e.opportunity.state === 'READY_FOR_REVIEW').length} ready` }
    }).concat([{ id: 'signals', label: 'Competitor signals', date: formatDate(snapshot.modeA.startedAt), live: false, summary: `${snapshot.modeA.listed} issues → ${snapshot.modeA.signals.length} read → ${snapshot.modeA.counts.qualified} qualified` }]),
    research: {
      mode: mode.mode,
      modeReason: mode.reason,
      known: rows.map((r) => ({ domain: r.domain, name: r.name, state: STATE_LABEL[r.state] ?? r.state })),
      estimate: { credits: 7, basis: '1 homepage scrape, 1 site map and up to 5 page scrapes; an estimate, not a quote' },
      budget: { maxPerRun: mode.budget.maxPerRun, maxPerProspect: mode.budget.maxPerProspect },
      candidates: (snapshot.candidates ?? []).map((c) => ({ name: c.name, domain: c.domain, rank: c.rank })),
      candidateSource: 'yc-oss “AI assistant” list, captured 12 Dec 2026',
    },
  }
  return <SkyHome data={data} />
}

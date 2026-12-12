import type { Metadata } from 'next'
import { snapshot } from '@/lib/snapshot'
import { runById, STATE_LABEL, stateTone } from '@/lib/data'
import { PageHeader } from '@/components/ui/panel'
import { Notice } from '@/components/ui/states'
import { ActivityTable, type ActivityRow } from '@/components/domain/activity-table'
import { Info } from 'lucide-react'

export const metadata: Metadata = { title: 'Activity' }

const PHASE_LABEL: Record<string, string> = { early: 'Early probes', '2A': 'Phase 2A', '2B': 'Phase 2B', '2D': 'Phase 2D' }

export default function ActivityPage() {
  const dup: Record<string, string> = {
    batch_10qt0zwmybej: 'Connection dropped before the batch id came back; it ran anyway. Its pages were submitted again (duplicate cost).',
    batch_u236sb1k8xdj: 'Looked stuck; 11 of its pages were resubmitted before it completed (duplicate cost).',
  }
  const olostep: ActivityRow[] = snapshot.requestLog.requests.map((r) => ({
    id: r.id,
    source: 'olostep',
    time: r.time,
    operation: r.what,
    company: r.context,
    endpoint: `${r.method} ${r.path}`,
    status: `HTTP ${r.status}`,
    statusTone: dup[r.id] ? 'warn' : 'ok',
    credits: 'Not itemized',
    cache: 'Not shown',
    retries: '—',
    failure: dup[r.id] ?? '',
    phase: PHASE_LABEL[r.phase] ?? r.phase,
    ref: r.id,
  }))
  const engine: ActivityRow[] = []
  for (const e of snapshot.opportunities) {
    const o = e.opportunity
    const run = runById(e.runId)!
    const at = run.capturedAt
    const base = { source: 'engine' as const, time: at, company: o.prospect.name ?? o.prospect.domain, cache: 'Replay', retries: '0', phase: run.label }
    engine.push({ ...base, id: `${e.key}:home`, operation: 'Read homepage', endpoint: 'POST /v1/scrapes', status: 'Replayed', statusTone: 'neutral', credits: '0 (replay)', failure: '', ref: o.prospect.website })
    for (const [i, r] of (o.proof?.requests ?? []).entries()) {
      const b = (r.body ?? {}) as { url?: string; url_to_scrape?: string }
      engine.push({ ...base, id: `${e.key}:${i}`, operation: r.path.includes('maps') ? 'Map site' : 'Scrape page', endpoint: `${r.method} ${r.path}`, status: 'Replayed', statusTone: 'neutral', credits: '0 (replay)', failure: '', ref: b.url_to_scrape ?? b.url ?? '' })
    }
    engine.push({ ...base, id: `${e.key}:outcome`, operation: `Outcome: ${STATE_LABEL[o.state]}`, endpoint: '—', status: STATE_LABEL[o.state] ?? o.state, statusTone: stateTone(o.state) === 'accent' ? 'neutral' : (stateTone(o.state) as ActivityRow['statusTone']), credits: '—', failure: o.state === 'REJECTED' || o.state === 'PARTIAL' ? (o.rejection?.explanation ?? '') : '', ref: o.id })
  }
  return (
    <div className="mx-auto max-w-[1320px] space-y-5">
      <PageHeader title="Activity" description="What ran, when, against which endpoint, and what it cost where Olostep reports it." />
      <Notice tone="neutral" icon={Info}>
        <strong className="font-medium">Olostep requests</strong> are all {olostep.length} of this project&rsquo;s entries in the Olostep dashboard log (Developer &gt; Logs, read 12 Dec 2026, 21:40 IST). The dashboard does not show credits, cache use or retries per request, so those columns say so instead of guessing. <strong className="font-medium">Engine runs</strong> are the SwitchSignal pipeline replaying those captures: no network, no credits. The dashboard reported a 3.7% server-error rate across all 219 account events; all of those errors predate this project: every request listed here returned HTTP 200. A batch counts as one request in the log.
      </Notice>
      <ActivityTable rows={[...olostep, ...engine]} />
    </div>
  )
}

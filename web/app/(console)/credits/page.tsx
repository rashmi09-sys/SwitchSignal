import type { Metadata } from 'next'
import { Info } from 'lucide-react'
import { snapshot } from '@/lib/snapshot'
import { modeInfo } from '@/lib/mode'
import { followUpEntries } from '@/lib/data'
import { PageHeader, Panel, PanelHeader } from '@/components/ui/panel'
import { liveCredits } from '@/lib/live'
import { Badge } from '@/components/ui/badge'
import { Notice } from '@/components/ui/states'
import { MetricStrip } from '@/components/domain/metric-strip'

export const metadata: Metadata = { title: 'Credits' }

export default function CreditsPage() {
  const live = liveCredits()
  const c = snapshot.credits
  const h = c.balanceHistory
  const mode = modeInfo()
  const last = h.phases.at(-1)!
  const duplicate = h.phases.reduce((n, p) => n + p.duplicateCredits, 0)
  const unexplained = h.phases.reduce((n, p) => n + p.unexplained, 0)
  const max = Math.max(...h.phases.map((p) => p.credits))
  const modeACredits = c.requests.filter((r) => /Mode A|issue|author|Discovery batch|batch_u236/i.test(r.what)).reduce((n, r) => n + r.estimated, 0)
  const verifiedProofs = snapshot.opportunities.filter((e) => e.opportunity.proof?.status === 'VERIFIED').length
  const cs = followUpEntries()[0]!
  const qualified = snapshot.modeA.counts.qualified

  return (
    <div className="mx-auto max-w-[1240px] space-y-6">
      <PageHeader eyebrow="Credits" title="Where the credits went." description="Olostep credits by phase, confirmed against the Olostep dashboard. These are historical snapshots from 12 Dec 2026, not a live balance." />
      {live && (
        <Panel data-testid="live-credits">
          <PanelHeader title="Live runs on this server" description="From the ledger this server writes during live research. Separate from the historical figures below." />
          <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
            {[
              ['Olostep calls', String(live.calls)],
              ['Credits reported by Olostep', String(live.reported)],
              ['Calls without a reported cost', String(live.unreported)],
              ['Refused by the budget', String(live.refused)],
            ].map(([k, v]) => (
              <div key={k} className="bg-surface px-5 py-3">
                <dt className="text-[13px] text-muted">{k}</dt>
                <dd className="font-display text-[22px] font-bold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      )}
      <Notice tone="neutral" icon={Info}>
        {mode.mode === 'live'
          ? 'Live research is enabled, but this page still shows the dashboard snapshots below. Check Settings for the live balance.'
          : `No live Olostep connection in this workspace. The last balance read from the dashboard was ${last.after.toLocaleString('en-US')} on 12 Dec 2026, about 21:40 IST.`}
      </Notice>

      <MetricStrip
        className="xl:grid-cols-7"
        items={[
          { label: 'Starting balance', value: h.start.balance, detail: 'Dashboard, before any spend' },
          { label: 'Last reported balance', value: last.after, detail: 'Dashboard snapshot, 12 Dec' },
          { label: 'Consumed', value: h.totalCredits, detail: 'Dashboard-confirmed' },
          { label: 'Estimated, unconfirmed', value: 0, detail: 'Every phase reconciled' },
          { label: 'Duplicate requests', value: duplicate, detail: 'Paid twice (Phase 2B)', tone: duplicate ? 'warn' : undefined },
          { label: 'Unknown cost', value: unexplained, detail: 'Above estimate, not itemized (2D)', tone: unexplained ? 'warn' : undefined },
          { label: 'Pending batches', value: h.pendingBatches, detail: 'None waiting to bill' },
        ]}
      />

      <Panel>
        <PanelHeader title="By phase" description={h.note} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead className="border-b border-line bg-subtle/60 text-xs text-muted">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Phase</th>
                <th className="w-[38%] px-4 py-2 text-left font-medium">Credits</th>
                <th className="px-4 py-2 text-right font-medium">Requests</th>
                <th className="px-4 py-2 text-right font-medium">Duplicate</th>
                <th className="px-4 py-2 text-right font-medium">Unexplained</th>
                <th className="px-4 py-2 text-right font-medium">Balance after</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <tr>
                <td className="px-4 py-2.5 text-muted">Start</td>
                <td />
                <td />
                <td />
                <td />
                <td className="px-4 py-2.5 text-right tabular">{h.start.balance.toLocaleString('en-US')}</td>
              </tr>
              {h.phases.map((p) => (
                <tr key={p.phase}>
                  <td className="px-4 py-2.5 font-medium text-ink">{p.phase}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${(p.credits / max) * 100}%` }} />
                      </div>
                      <span className="w-8 text-right tabular text-ink">{p.credits}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular text-muted">{p.requests}</td>
                  <td className="px-4 py-2.5 text-right tabular">{p.duplicateCredits ? <Badge tone="warn">{p.duplicateCredits}</Badge> : <span className="text-faint">0</span>}</td>
                  <td className="px-4 py-2.5 text-right tabular">{p.unexplained ? <Badge tone="warn">{p.unexplained}</Badge> : <span className="text-faint">0</span>}</td>
                  <td className="px-4 py-2.5 text-right tabular text-ink">{p.after.toLocaleString('en-US')}</td>
                </tr>
              ))}
              <tr className="bg-subtle/50 font-medium">
                <td className="px-4 py-2.5">Total</td>
                <td className="px-4 py-2.5 tabular">{h.totalCredits}</td>
                <td className="px-4 py-2.5 text-right tabular">{h.phases.reduce((n, p) => n + p.requests, 0)}</td>
                <td className="px-4 py-2.5 text-right tabular">{duplicate}</td>
                <td className="px-4 py-2.5 text-right tabular">{unexplained}</td>
                <td className="px-4 py-2.5 text-right tabular">{last.after.toLocaleString('en-US')}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Cost per outcome" description="Only where the data supports it." />
          <ul className="divide-y divide-line text-[13px]">
            <li className="flex items-start justify-between gap-4 px-4 py-3">
              <div>
                <p className="text-ink">Rezora customer-site proof</p>
                <p className="text-xs text-muted">1 verified, relevant proof: {cs.opportunity.proof!.rows.length} sections, caller demo, 4 drafts. Dashboard-confirmed for this run.</p>
              </div>
              <span className="shrink-0 font-semibold tabular text-ink">{c.phase2d.totals.actual} credits</span>
            </li>
            <li className="flex items-start justify-between gap-4 px-4 py-3">
              <div>
                <p className="text-ink">Competitor discovery (Phase 2B, itemized)</p>
                <p className="text-xs text-muted">161 issues listed, 24 read, 0 qualified. Includes the duplicated work.</p>
              </div>
              <span className="shrink-0 font-semibold tabular text-ink">{modeACredits} credits</span>
            </li>
            <li className="flex items-start justify-between gap-4 px-4 py-3">
              <div>
                <p className="text-ink">Per qualified switching lead</p>
                <p className="text-xs text-muted">Not meaningful: {qualified} qualified so far.</p>
              </div>
              <span className="shrink-0 text-muted">—</span>
            </li>
            <li className="flex items-start justify-between gap-4 px-4 py-3">
              <div>
                <p className="text-ink">Per verified proof, all phases</p>
                <p className="text-xs text-muted">Not shown as a unit cost: most of the {h.totalCredits} credits built and tested the recipes. {verifiedProofs} prospect proof verified.</p>
              </div>
              <span className="shrink-0 text-muted">—</span>
            </li>
          </ul>
        </Panel>

        <Panel>
          <PanelHeader title="Spending controls" description="Enforced in the engine and on the server." />
          <ul className="space-y-2.5 px-4 py-3 text-[13px] leading-relaxed text-ink-2">
            <li>Every call reserves its estimated cost before it is sent; the check and the hold happen in one step, so parallel calls cannot overspend.</li>
            <li>Live research limit: {mode.budget.maxPerProspect} credits per prospect, {mode.budget.maxPerRun} per run, never above {mode.budget.hardCap}, whatever the environment says.</li>
            <li>A batch is recorded before it is submitted. The same pages reuse the existing batch; pages in an unfinished batch, or one whose connection dropped, cannot be resubmitted until a person checks the dashboard log.</li>
            <li>A chargeable request that times out or returns 5xx is never retried. HTTP 402 stops all spending.</li>
            <li>Live runs need the operator token and an explicit spending confirmation. The web app never spends from a public page.</li>
          </ul>
        </Panel>
      </div>

      <Panel>
        <PanelHeader title="Itemized requests" description="Phase 2B and Phase 2D, reconciled against the dashboard log." />
        <ul className="divide-y divide-line">
          {c.requests.map((r) => (
            <li key={r.what} className="flex items-start justify-between gap-4 px-4 py-2.5 text-[13px]">
              <span className="text-ink-2">
                {r.what} {r.duplicate && <Badge tone="warn" className="ml-1">duplicate</Badge>}
              </span>
              <span className="shrink-0 tabular text-ink">{r.estimated}</span>
            </li>
          ))}
          {c.phase2d.requests.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-4 px-4 py-2.5 text-[13px]">
              <span className="text-ink-2">
                <Badge tone="outline" className="mr-1.5">2D</Badge>
                {r.what} <span className="font-mono text-2xs text-faint">{r.id}</span>
              </span>
              <span className="shrink-0 tabular text-ink">{r.estimated}</span>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-muted">Phase 2D: {c.phase2d.totals.explanation}</p>
      </Panel>

      <Panel>
        <PanelHeader title="Lessons recorded" />
        <ul className="list-disc space-y-1.5 py-3 pl-8 pr-4 text-[13px] leading-relaxed text-ink-2">
          {c.lessons.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </Panel>
    </div>
  )
}

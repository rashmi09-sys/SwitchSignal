import type { Metadata } from 'next'
import { Check, Minus } from 'lucide-react'
import { snapshot } from '@/lib/snapshot'
import { modeInfo } from '@/lib/mode'
import { PageHeader, Panel, PanelHeader } from '@/components/ui/panel'
import { Badge } from '@/components/ui/badge'
import { ConnectionCheck } from '@/components/domain/connection-check'

export const metadata: Metadata = { title: 'Settings' }
export const dynamic = 'force-dynamic'

function Row({ label, ok, children }: { label: string; ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span className={ok ? 'mt-0.5 grid size-4 place-items-center rounded-full bg-ok-soft text-ok' : 'mt-0.5 grid size-4 place-items-center rounded-full bg-subtle text-faint'}>
        {ok ? <Check className="size-2.5" strokeWidth={3} /> : <Minus className="size-2.5" strokeWidth={3} />}
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-ink">{label}</p>
        <div className="text-xs leading-relaxed text-muted">{children}</div>
      </div>
    </li>
  )
}

export default function SettingsPage() {
  const m = modeInfo()
  return (
    <div className="mx-auto max-w-[960px] space-y-6">
      <PageHeader title="Settings" description="Data mode, the Olostep connection and spending limits. Values come from the server environment; secrets are never shown." />

      <Panel id="data-mode">
        <PanelHeader title="Data mode" actions={<Badge tone={m.mode === 'live' ? 'ok' : 'neutral'} dot>{m.mode === 'live' ? 'Live research' : 'Captured demo'}</Badge>} description={m.reason} />
        <div className="grid gap-px bg-line md:grid-cols-2">
          <section className="bg-surface p-4">
            <h3 className="text-[13px] font-semibold text-ink">Captured demo</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">Real Olostep responses captured on 12 Dec 2026, replayed through the SwitchSignal engine. Works with no credentials and spends nothing. Every screen says when it shows captured data.</p>
          </section>
          <section className="bg-surface p-4">
            <h3 className="text-[13px] font-semibold text-ink">Live research</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">Runs the engine against the Olostep REST API. Each run shows its estimate first, needs the operator token and an explicit spending confirmation, and stops at the server-side limit. It never falls back to captured results.</p>
          </section>
        </div>
        <ul className="divide-y divide-line border-t border-line">
          <Row label="SWITCHSIGNAL_MODE=live" ok={m.liveRequested}>Turns live research on. Without it the app stays in captured demo mode.</Row>
          <Row label="OLOSTEP_API_KEY" ok={m.olostepKeyConfigured}>Server-side only. Never sent to the browser or included in proof pages.</Row>
          <Row label="SWITCHSIGNAL_OPERATOR_TOKEN" ok={m.operatorTokenConfigured}>At least 24 characters. Required for every live run, and to approve proof pages from anywhere but this machine.</Row>
          <Row label="SWITCHSIGNAL_CONSOLE_PASSWORD" ok={m.consolePasswordConfigured}>Protects the whole console with a password. Set it before deploying; only approved proof pages stay public.</Row>
        </ul>
      </Panel>

      <div className="grid gap-6 md:grid-cols-2">
        <Panel>
          <PanelHeader title="Olostep connection" description="Checking uses GET /user/credits/info, which does not use credits." />
          <div className="p-4">
            <ConnectionCheck keyConfigured={m.olostepKeyConfigured} />
            <p className="mt-3 text-xs leading-relaxed text-muted">Last balance read from the dashboard: {snapshot.credits.balanceHistory.phases.at(-1)!.after.toLocaleString('en-US')} (12 Dec 2026, about 21:40 IST). This is a snapshot, not live.</p>
          </div>
        </Panel>
        <Panel>
          <PanelHeader title="Spending limits" description="Enforced on the server for live research." />
          <dl className="divide-y divide-line text-[13px]">
            <div className="flex justify-between px-4 py-2.5"><dt className="text-muted">Per prospect</dt><dd className="tabular text-ink">{m.budget.maxPerProspect} credits</dd></div>
            <div className="flex justify-between px-4 py-2.5"><dt className="text-muted">Per run</dt><dd className="tabular text-ink">{m.budget.maxPerRun} credits</dd></div>
            <div className="flex justify-between px-4 py-2.5"><dt className="text-muted">Hard cap (code)</dt><dd className="tabular text-ink">{m.budget.hardCap} credits</dd></div>
            <div className="flex justify-between px-4 py-2.5"><dt className="text-muted">Worst-case estimate per prospect</dt><dd className="tabular text-ink">7 credits</dd></div>
          </dl>
          <p className="border-t border-line px-4 py-2.5 text-xs text-muted">Set with SWITCHSIGNAL_MAX_CREDITS_PER_PROSPECT and SWITCHSIGNAL_MAX_CREDITS_PER_RUN; values above the hard cap are lowered to it.</p>
        </Panel>
      </div>

      <Panel>
        <PanelHeader title="Workspace" />
        <dl className="grid gap-px bg-line text-[13px] sm:grid-cols-2">
          {[
            ['Workspace', 'Olostep GTM · private'],
            ['Snapshot built from engine', snapshot.builtFrom.engineCommit ?? 'unknown'],
            ['Captured data', `${snapshot.opportunities.length} research runs, ${snapshot.modeA.listed} competitor issues, ${snapshot.recipeRuns.length} recipe validations`],
            ['Review state', 'Outreach review status and imports are kept in this browser only'],
            ['Proof page sharing', 'Stored on the server in .data/proof-state.json; drafts are never public'],
            ['Sending', 'Disabled. SwitchSignal never sends email, LinkedIn messages or comments'],
          ].map(([k, v]) => (
            <div key={k} className="bg-surface px-4 py-3">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="mt-0.5 text-ink-2">{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  )
}

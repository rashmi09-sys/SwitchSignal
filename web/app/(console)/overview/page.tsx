import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowRight, ArrowUpRight, CircleAlert, Clock, FlaskConical, ListChecks, Phone, ShieldCheck } from 'lucide-react'
import { snapshot } from '@/lib/snapshot'
import { benchmarkEntries, followUpEntries, overviewMetrics, rejectionReasons, runById, STATE_LABEL, labelForUseCase } from '@/lib/data'
import { modeInfo } from '@/lib/mode'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { Badge } from '@/components/ui/badge'
import { IntentBadge, RelevanceBadge, StateBadge, TechnicalBadge } from '@/components/ui/status'
import { ButtonLink } from '@/components/ui/button'
import { Notice } from '@/components/ui/states'
import { HeroResearch } from '@/components/domain/hero-research'
import { MetricStrip } from '@/components/domain/metric-strip'
import { formatDateTime } from '@/lib/utils'

export const metadata: Metadata = { title: 'Overview' }

const PRIORITY: Record<string, number> = { READY_FOR_REVIEW: 0, VERIFIED: 1, RECIPE_SELECTED: 2, PARTIAL: 3, INSUFFICIENT_EVIDENCE: 4, ERROR: 5, REJECTED: 6 }

export default function OverviewPage() {
  const m = overviewMetrics()
  const mode = modeInfo()
  const queue = [...snapshot.opportunities].sort((a, b) => (PRIORITY[a.opportunity.state] ?? 9) - (PRIORITY[b.opportunity.state] ?? 9))
  const rez = followUpEntries()[0]!
  const rezProof = rez.opportunity.proof!
  const demo = rezProof.agentDemo!
  const stale = rezProof.droppedRows.filter((d) => d.check === 'stale').length
  const reasons = rejectionReasons()
  const partial = benchmarkEntries().filter((e) => e.opportunity.state === 'PARTIAL')
  const modeA = snapshot.modeA
  const pain = modeA.signals.filter((s) => s.assessment.buyingIntent.level !== 'none').length

  return (
    <div className="mx-auto max-w-[1240px] space-y-6">
      <section className="space-y-4 pt-1">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">Who should you reach out to today?</h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-muted">
            SwitchSignal reads a company&rsquo;s website, does a small piece of real work for it with Olostep, checks every result against its source, and only then drafts outreach. No proof, no pitch.
          </p>
        </div>
        <HeroResearch />
      </section>

      {mode.mode === 'captured' && (
        <Notice tone="neutral" icon={Clock} className="max-w-none">
          {snapshot.disclosure} <Link href="/settings#data-mode" className="font-medium text-accent hover:underline">About data modes</Link>
        </Notice>
      )}

      <MetricStrip
        items={[
          { label: 'Prospects researched', value: m.prospects.value, detail: m.prospects.detail, href: '/prospects' },
          { label: 'Signals discovered', value: m.signals.value, detail: m.signals.detail, href: '/discover' },
          { label: 'Verified proofs', value: m.verified.value, detail: m.verified.detail, href: '/proof-lab', tone: 'ok' },
          { label: 'Ready for review', value: m.ready.value, detail: m.ready.detail, href: '/outreach' },
          { label: 'Rejected', value: m.rejected.value, detail: m.rejected.detail, href: '/prospects?state=REJECTED' },
          { label: 'Outreach drafts', value: m.drafts.value, detail: m.drafts.detail, href: '/outreach' },
          { label: 'Credits consumed', value: m.credits.value, detail: m.credits.detail, href: '/credits' },
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <Panel>
            <PanelHeader
              title="Opportunity queue"
              description="Every research run, most actionable first. The original benchmark and later runs are kept apart."
              icon={<ListChecks className="size-3.5 text-muted" />}
              actions={<ButtonLink href="/prospects" size="sm" variant="ghost">All prospects <ArrowRight className="size-3.5" /></ButtonLink>}
            />
            <ul className="divide-y divide-line">
              {queue.map((e) => {
                const o = e.opportunity
                const a = o.assessment
                const run = runById(e.runId)!
                return (
                  <li key={e.key}>
                    <Link href={`/prospects/${o.prospect.domain}?run=${e.runId}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 transition-colors hover:bg-subtle/60 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ink">{o.prospect.name}</span>
                          <Badge tone={run.kind === 'benchmark' ? 'outline' : 'accent'}>{run.kind === 'benchmark' ? 'Benchmark' : 'Follow-up run'}</Badge>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted">{labelForUseCase(o)} · {o.rejection?.explanation ?? o.proof?.summary ?? STATE_LABEL[o.state]}</p>
                      </div>
                      <div className="col-span-2 flex flex-wrap items-center gap-1.5 md:col-span-1">
                        <span className="text-2xs text-faint md:hidden">Proof · Relevance · Intent</span>
                        <TechnicalBadge status={a?.technicalProof.status ?? 'NOT_RUN'} />
                        <RelevanceBadge level={a?.businessRelevance.level ?? 'none'} />
                        <IntentBadge level={a?.buyingIntent.level ?? 'none'} />
                      </div>
                      <div className="col-start-2 row-start-1 md:col-start-auto md:row-start-auto">
                        <StateBadge state={o.state} />
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
            <p className="border-t border-line px-4 py-2.5 text-xs text-muted">
              Badges show three separate answers: did the proof work, would this company care, and is there evidence it wants to buy. They are never added into one score.
            </p>
          </Panel>

          <Panel>
            <PanelHeader
              title="First verified customer-site proof: Rezora IO"
              description="An AI voice agent for real-estate businesses, proven on the kind of website its customers have."
              icon={<ShieldCheck className="size-3.5 text-ok" />}
              actions={<ButtonLink href="/proof-lab?run=rezora-customer-site" size="sm" variant="secondary"><FlaskConical className="size-3.5" />Open in Proof Lab</ButtonLink>}
            />
            <div className="grid gap-px bg-line sm:grid-cols-4">
              {[
                [String(rezProof.rows.length), 'verified knowledge sections'],
                [String(stale), 'outdated sections rejected'],
                [`${demo.answers.filter((a) => a.answered).length} of ${demo.answers.length}`, 'caller questions answered'],
                [String(snapshot.credits.phase2d.totals.actual), 'Olostep credits (dashboard)'],
              ].map(([v, l]) => (
                <div key={l} className="bg-surface px-4 py-3">
                  <p className="text-lg font-semibold tabular text-ink">{v}</p>
                  <p className="text-xs text-muted">{l}</p>
                </div>
              ))}
            </div>
            <div className="space-y-3 px-4 py-3.5">
              <div className="flex items-start gap-2.5 rounded-md bg-subtle px-3 py-2.5">
                <Phone className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden="true" />
                <p className="text-[13px] leading-relaxed text-ink-2">
                  <span className="text-muted">Caller: </span>&ldquo;{demo.answers[3]!.question}&rdquo;
                  <span className="mt-0.5 block text-ink"><span className="text-muted">Agent: </span>&ldquo;{demo.answers[3]!.answer}&rdquo;</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    Asked &ldquo;{demo.unsupported.question}&rdquo; it declines: the site never says.
                  </span>
                </p>
              </div>
              <p className="text-xs leading-relaxed text-muted">{rezProof.illustrative!.notice}</p>
            </div>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel>
            <PanelHeader title="Recommended next actions" />
            <ol className="divide-y divide-line text-[13px]">
              <li className="px-4 py-3">
                <p className="font-medium text-ink">Review Rezora IO before anything is sent</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">The proof page is a draft and {rez.opportunity.outreach!.drafts.length} drafts passed every check. A person decides.</p>
                <Link href="/outreach?prospect=rezora.io" className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">Open outreach review <ArrowRight className="size-3" /></Link>
              </li>
              {partial.length > 0 && (
                <li className="px-4 py-3">
                  <p className="font-medium text-ink">{partial.map((e) => e.opportunity.prospect.name).join(' and ')}: not enough evidence</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">Each produced 1 verified record (a sample needs 3). Their sites had little readable content. Skip, or choose specific pages.</p>
                  <Link href={`/prospects/${partial[0]!.opportunity.prospect.domain}`} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">See why <ArrowRight className="size-3" /></Link>
                </li>
              )}
              <li className="px-4 py-3">
                <p className="font-medium text-ink">No competitor complaint qualified yet</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{pain} of {modeA.signals.length} examined issues show real pain, but none is tied to a named company. Widening the searches needs approved credits.</p>
                <Link href="/discover" className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">Open Discover <ArrowRight className="size-3" /></Link>
              </li>
              {mode.mode === 'captured' && (
                <li className="px-4 py-3">
                  <p className="font-medium text-ink">Connect live research</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">This workspace shows captured results. Live runs need an Olostep key, an operator token and a spending limit.</p>
                  <Link href="/settings#data-mode" className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">Settings <ArrowRight className="size-3" /></Link>
                </li>
              )}
            </ol>
          </Panel>

          <Panel>
            <PanelHeader title="Why opportunities were rejected" description="Counted from the stored decisions." icon={<CircleAlert className="size-3.5 text-muted" />} />
            <ul className="divide-y divide-line">
              {reasons.map((r) => (
                <li key={r.reason} className="flex items-start justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[13px] text-ink-2">{r.reason}</p>
                    <p className="text-2xs text-faint">{r.where}</p>
                  </div>
                  <span className="shrink-0 font-medium tabular text-ink">{r.count}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel>
            <PanelHeader title="Recent executions" description="Olostep requests from the dashboard log" actions={<ButtonLink href="/activity" size="sm" variant="ghost">All <ArrowRight className="size-3.5" /></ButtonLink>} />
            <ul className="divide-y divide-line">
              {snapshot.requestLog.requests.slice(0, 6).map((r) => (
                <li key={r.id} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <code className="truncate font-mono text-xs text-ink-2">{r.path}</code>
                    <span className="shrink-0 text-2xs text-faint">{formatDateTime(r.time)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">{r.what}</p>
                </li>
              ))}
            </ul>
            <Link href="/activity" className="flex items-center gap-1 border-t border-line px-4 py-2.5 text-xs font-medium text-accent hover:bg-subtle">
              Execution history <ArrowUpRight className="size-3" />
            </Link>
          </Panel>
        </div>
      </div>
    </div>
  )
}

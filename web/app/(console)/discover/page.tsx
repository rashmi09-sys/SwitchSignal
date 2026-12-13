import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Info } from 'lucide-react'
import { snapshot } from '@/lib/snapshot'
import { competitorOf, COMPETITORS, repoOf } from '@/lib/data'
import { modeInfo } from '@/lib/mode'
import { PageHeader } from '@/components/ui/panel'
import { Notice } from '@/components/ui/states'
import { DiscoverInput } from '@/components/domain/discover-input'
import { SignalsExplorer } from '@/components/domain/signals-explorer'
import { cn } from '@/lib/utils'
import research from '@/data/signal-research.json'
import { stageSignal, STAGE_LABEL } from '../../../../src/lib/signals/stages.ts'

export const metadata: Metadata = { title: 'Discover' }

export default function DiscoverPage() {
  const m = snapshot.modeA
  const mode = modeInfo()
  const competitors = [...new Set(Object.values(COMPETITORS))]
  const repos = [...new Set(m.searches.map((s) => s.repo))]
  const named = m.signals.filter((s) => s.company.name).length
  const searches = m.searches.map((s) => ({ ...s, competitor: COMPETITORS[s.repo] ?? s.repo }))
  const notes = research.results as Record<string, { read: boolean; companyNote: string; affectedUrls: string[]; cost: string | null; switching: string | null; fix: string | null }>
  const signals = m.signals.map((s) => {
    const r = notes[s.issue.url] ?? null
    const st = stageSignal({ title: s.issue.title, url: s.issue.url, selfHosted: s.selfHosted, linkedFixes: s.linkedFixes, companyName: s.company?.name ?? null, retestOutcome: s.retest?.outcome ?? null, affectedUrls: r?.affectedUrls })
    return { ...s, competitor: competitorOf(s.issue.url), repo: repoOf(s.issue.url), staged: { ...st, stageLabel: STAGE_LABEL[st.stage], research: r } }
  })
  const staged = m.screened.map((x) => {
    const s = m.signals.find((y) => y.issue.url === x.url)
    return stageSignal({ title: x.title, url: x.url, selfHosted: s?.selfHosted, linkedFixes: s?.linkedFixes, companyName: s?.company?.name ?? null, retestOutcome: s?.retest?.outcome ?? null, screenedReason: x.examined ? null : x.reason })
  })
  const stageCount = (k: string) => staged.filter((x) => x.stage === k).length
  const funnel = [
    { value: m.listed, label: 'Issues listed', detail: `${m.searches.length} GitHub searches`, zero: false },
    { value: m.screenedOut, label: 'Screened out', detail: 'Ruled out from the list alone', zero: false },
    { value: m.signals.length, label: 'Examined', detail: 'Read in full', zero: false },
    { value: stageCount('research_needed'), label: 'Research needed', detail: `${signals.filter((s) => s.staged.research?.affectedUrls.length).length} with a public page to test`, zero: false },
    { value: stageCount('opportunity') + stageCount('outreach_ready'), label: 'Opportunities', detail: `${named} reporters named a company`, zero: true },
  ]
  const screened = m.screened.map((s) => ({ ...s, competitor: competitorOf(s.url) }))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Signals"
        title="Find customers looking for a change."
      />
      <DiscoverInput mode={mode.mode} />

      <section aria-label="Discovery funnel" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[15px] text-ink-2" title={competitors.join(', ')}><span className="font-semibold text-ink">{competitors.length} competitors</span> · <span className="font-semibold text-ink">{repos.length} repositories</span></p>
          <p className="font-mono text-[12px] text-muted" title="Stages overlap; they are not added up.">Overlapping stages</p>
        </div>
        <ol className="grid gap-2 sm:grid-cols-5" data-testid="discover-funnel">
          {funnel.map((f, i) => (
            <li key={f.label} className={cn('relative rounded-2xl border px-4 py-4', f.zero ? 'border-forest bg-forest text-white' : 'border-line bg-surface-warm')} style={{ marginTop: f.zero ? 0 : undefined }}>
              <p className={cn('font-display text-[34px] font-bold leading-none tabular tracking-[-0.04em]', f.zero ? 'text-lime' : 'text-ink')}>{f.value}</p>
              <p className={cn('mt-2 text-[14px] font-semibold', f.zero ? 'text-white' : 'text-ink')}>{f.label}</p>
              <p className={cn('mt-0.5 text-[12.5px] leading-relaxed', f.zero ? 'text-white/70' : 'text-muted')}>{f.detail}</p>
              <span aria-hidden="true" className={cn('absolute inset-x-4 bottom-0 h-1 rounded-full', f.zero ? 'bg-lime' : 'bg-forest/70')} style={{ width: `${Math.max(4, (f.value / funnel[0]!.value) * 100)}%`, maxWidth: 'calc(100% - 2rem)' }} />
              {i < funnel.length - 1 && <span aria-hidden="true" className="absolute -right-2 top-1/2 z-10 hidden size-4 -translate-y-1/2 place-items-center rounded-full bg-forest text-[9px] text-lime sm:grid">→</span>}
            </li>
          ))}
        </ol>
      </section>

      <Notice tone="accent" icon={Info} title={`${stageCount('research_needed')} problems worth researching. No company identified yet.`}>
        A complementary channel to company discovery. Open a signal for its evidence and next step.
      </Notice>

      <Suspense>
        <SignalsExplorer signals={signals} screened={screened} searches={searches} />
      </Suspense>
      <p className="text-xs text-muted">Saved Olostep capture, replayed. Author handles anonymized.</p>
    </div>
  )
}

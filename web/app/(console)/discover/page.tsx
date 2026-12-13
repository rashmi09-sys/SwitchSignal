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

export const metadata: Metadata = { title: 'Discover' }

export default function DiscoverPage() {
  const m = snapshot.modeA
  const mode = modeInfo()
  const competitors = [...new Set(Object.values(COMPETITORS))]
  const repos = [...new Set(m.searches.map((s) => s.repo))]
  const pain = m.signals.filter((s) => s.assessment.buyingIntent.level !== 'none').length
  const testable = m.signals.filter((s) => s.assessment.technicalProof.status !== 'NOT_TESTABLE').length
  const named = m.signals.filter((s) => s.company.name).length
  const funnel = [
    { value: m.listed, label: 'Issues listed', detail: `${m.searches.length} GitHub searches`, zero: false },
    { value: m.screenedOut, label: 'Screened out', detail: 'Ruled out from the list alone', zero: false },
    { value: m.signals.length, label: 'Examined', detail: 'Read in full', zero: false },
    { value: pain, label: 'Real pain', detail: `${named} tied to a named company`, zero: false },
    { value: m.counts.qualified, label: 'Qualified', detail: `${m.counts.proofsRun} re-tests; ${testable} named a public page`, zero: true },
  ]
  const searches = m.searches.map((s) => ({ ...s, competitor: COMPETITORS[s.repo] ?? s.repo }))
  const signals = m.signals.map((s) => ({ ...s, competitor: competitorOf(s.issue.url), repo: repoOf(s.issue.url) }))
  const screened = m.screened.map((s) => ({ ...s, competitor: competitorOf(s.url) }))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Discover"
        title="Who’s looking for a better solution?"
        description="Public complaints about competitors, read one by one. Each is checked for a named company and re-tested before anyone could be contacted."
      />
      <DiscoverInput mode={mode.mode} />

      <section aria-label="Discovery funnel" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[15px] text-ink-2"><span className="font-semibold text-ink">{competitors.length} competitors</span> across <span className="font-semibold text-ink">{repos.length} repositories</span>: {competitors.join(', ')}. Chosen by hand, not inferred.</p>
          <p className="font-mono text-[12px] text-muted">Stages overlap; they are not added up.</p>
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

      <Notice tone="accent" icon={Info} title={`${pain} real problems. No verified buyers yet.`}>
        Most complaints come from people running the self-hosted version, already have a fix in progress, or come from authors whose public profile names no company. Real pain without a company behind it is not a sales lead, so none is shown as one. Every decision below lists its reasons.
      </Notice>

      <Suspense>
        <SignalsExplorer signals={signals} screened={screened} searches={searches} />
      </Suspense>
      <p className="text-xs text-muted">Captured {new Date(m.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} through the Olostep connected tool. Author handles are anonymized; no personal data is stored.</p>
    </div>
  )
}

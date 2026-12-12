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
  const steps = [
    { title: 'Understand company', value: 'Olostep', detail: 'Web scraping, crawling and structured-data API. Seller profile written by hand for this run.' },
    { title: 'Identify competitors', value: `${competitors.length} competitors`, detail: `${repos.length} public repositories: ${competitors.join(', ')}. Chosen by hand, not inferred.` },
    { title: 'Discover customer problems', value: `${m.listed} issues`, detail: `Open issues listed by ${m.searches.length} GitHub searches.` },
    { title: 'Evaluate evidence', value: `${m.signals.length} examined`, detail: `${m.screenedOut} ruled out from the list alone. ${pain} of the ${m.signals.length} read in full show real pain.` },
    { title: 'Test solution', value: `${m.counts.proofsRun} re-tests`, detail: `${testable} examined issues named a public page; all were ruled out before a re-test was worth a credit.` },
    { title: 'Qualify opportunity', value: `${m.counts.qualified} qualified`, detail: `${named} issues tied to a named company. A lead needs real pain, a company, and a re-test that works.`, tone: 'zero' },
  ]
  const searches = m.searches.map((s) => ({ ...s, competitor: COMPETITORS[s.repo] ?? s.repo }))
  const signals = m.signals.map((s) => ({ ...s, competitor: competitorOf(s.issue.url), repo: repoOf(s.issue.url) }))
  const screened = m.screened.map((s) => ({ ...s, competitor: competitorOf(s.url) }))

  return (
    <div className="mx-auto max-w-[1320px] space-y-6">
      <PageHeader
        title="Discover"
        description="Find companies that are struggling with a competitor, using public evidence only. Each complaint is read, checked for a named company, and re-tested before anyone is contacted."
      />
      <DiscoverInput mode={mode.mode} />

      <ol className="grid overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" aria-label="Discovery workflow">
        {steps.map((s, i) => (
          <li key={s.title} className={cn('relative border-b border-r border-line px-4 py-3.5', 'lg:[&:nth-child(3n)]:border-r-0 2xl:[&:nth-child(3n)]:border-r 2xl:[&:nth-child(6n)]:border-r-0 2xl:border-b-0')}>
            <p className="flex items-center gap-2 text-xs text-muted">
              <span className="grid size-[18px] place-items-center rounded-full border border-line-strong text-[10px] font-semibold tabular text-ink-2">{i + 1}</span>
              {s.title}
            </p>
            <p className={cn('mt-1.5 text-[15px] font-semibold tabular', s.tone === 'zero' ? 'text-ink' : 'text-ink')}>{s.value}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{s.detail}</p>
          </li>
        ))}
      </ol>

      <Notice tone="accent" icon={Info} title="Zero qualified switching leads is the honest result of this run">
        Most complaints come from people running the self-hosted version, already have a fix in progress, or come from authors whose public profile names no company. Real pain without a company behind it is not a sales lead, so none is shown as one. Every decision below lists its reasons.
      </Notice>

      <Suspense>
        <SignalsExplorer signals={signals} screened={screened} searches={searches} />
      </Suspense>
      <p className="text-xs text-muted">Captured {new Date(m.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} through the Olostep connected tool. Author handles are anonymized; no personal data is stored.</p>
    </div>
  )
}

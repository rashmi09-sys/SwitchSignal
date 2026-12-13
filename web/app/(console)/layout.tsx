import { AppShell } from '@/components/shell/app-shell'
import type { SearchItem } from '@/components/shell/command-menu'
import { snapshot } from '@/lib/snapshot'
import { modeInfo } from '@/lib/mode'
import { CATEGORY_LABEL, competitorOf, prospectRows, STATE_LABEL } from '@/lib/data'

export const dynamic = 'force-dynamic'

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const mode = modeInfo()
  const rows = prospectRows()
  const history = snapshot.credits.balanceHistory
  const last = history.phases.at(-1)!

  const search: SearchItem[] = [
    ...[
      ['Switchboard', '/switchboard'], ['Overview', '/overview'], ['Discover', '/discover'], ['Prospects', '/prospects'], ['Proof Lab', '/proof-lab'], ['Outreach', '/outreach'], ['Activity', '/activity'], ['Credits', '/credits'], ['Settings', '/settings'],
    ].map(([label, href]) => ({ id: `page:${href}`, group: 'Pages' as const, label: label!, href: href! })),
    ...rows.map((r) => ({ id: `p:${r.domain}`, group: 'Prospects' as const, label: r.name, hint: `${r.domain} · ${STATE_LABEL[r.state] ?? r.state}`, href: `/prospects/${r.domain}`, keywords: [r.oneLiner ?? '', r.useCase] })),
    { id: 'run:rezora-cs', group: 'Proof runs' as const, label: 'Rezora IO: customer-site proof', hint: '49 sections · verified', href: '/proof-lab?run=rezora-customer-site', keywords: ['goodhart', 'real estate', 'caller', 'agent'] },
    { id: 'run:rezora-docs', group: 'Proof runs' as const, label: 'Rezora IO: own-docs proof', hint: 'verified, weak relevance', href: '/proof-lab?run=rezora-own-docs' },
    ...snapshot.recipeRuns.map((r) => ({ id: `run:${r.id}`, group: 'Proof runs' as const, label: r.title, hint: `${r.recipe} · ${r.status.toLowerCase()}`, href: `/proof-lab?run=${r.id}` })),
    ...snapshot.modeA.signals.map((s) => ({ id: `s:${s.issue.url}`, group: 'Signals' as const, label: s.issue.title, hint: `${competitorOf(s.issue.url)} #${s.issue.number} · ${CATEGORY_LABEL[s.category ?? ''] ?? ''}`, href: `/discover?signal=${encodeURIComponent(s.issue.url)}` })),
  ]
  const names = Object.fromEntries(rows.map((r) => [r.domain, r.name]))

  return (
    <AppShell
      search={search}
      names={names}
      info={{
        mode: mode.mode,
        modeReason: mode.reason,
        balance: { value: last.after, asOf: '12 Dec' },
        signals: snapshot.modeA.listed,
        initials: (process.env.SWITCHSIGNAL_WORKSPACE_INITIALS || 'RB').slice(0, 2).toUpperCase(),
        engineCommit: snapshot.builtFrom.engineCommit,
        research: {
          mode: mode.mode,
          modeReason: mode.reason,
          evaluation: mode.evaluation,
          ownKey: mode.ownKey,
          signupUrl: mode.signupUrl,
          liveSearch: process.env.SWITCHSIGNAL_LIVE_SEARCH === 'on',
          known: rows.map((r) => ({ domain: r.domain, name: r.name, state: STATE_LABEL[r.state] ?? r.state })),
          estimate: { credits: 7, basis: '1 homepage scrape, 1 site map and up to 5 page scrapes; an estimate, not a quote' },
          budget: { maxPerRun: mode.budget.maxPerRun, maxPerProspect: mode.budget.maxPerProspect },
          candidates: (snapshot.candidates ?? []).map((c) => ({ name: c.name, domain: c.domain, rank: c.rank })),
          candidateSource: 'yc-oss “AI assistant” list, captured 12 Dec 2026',
      directory: (snapshot.directory?.rows ?? []).map((r) => ({ name: r.name, domain: r.domain, oneLiner: r.oneLiner })),
        },
      }}
    >
      {children}
    </AppShell>
  )
}

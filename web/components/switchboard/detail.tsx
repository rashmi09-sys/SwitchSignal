'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowUpRight, Check, Minus } from 'lucide-react'
import type { Board, BoardCompany, BoardNode, Explanation, JourneyStep } from '@/lib/board'
import { cn } from '@/lib/utils'
import { Avatar, StatePill } from './switchboard'
import { CallerTest } from './caller-test'

const STEP_DOT: Record<JourneyStep['tone'], string> = { green: 'bg-[#189bff]', amber: 'bg-[#d39a3a]', grey: 'bg-[#a9b8cc]', red: 'bg-[#b74838]' }

export function Journey({ steps }: { steps: JourneyStep[] }) {
  return (
    <ol className="relative space-y-0" aria-label="Research journey">
      {steps.map((s, i) => (
        <li key={i} className="relative flex items-start gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 && <span className="absolute left-[7px] top-4 h-full w-[3px] rounded-full bg-line" aria-hidden="true" />}
          <span className={cn('relative mt-[3px] size-[17px] shrink-0 rounded-full border-[4px] border-surface', STEP_DOT[s.tone])} aria-hidden="true" />
          <span className={cn('text-[15px]', s.tone === 'grey' ? 'text-muted' : 'text-ink')}>{s.label}</span>
        </li>
      ))}
    </ol>
  )
}

function ExplanationView({ e }: { e: Explanation }) {
  return (
    <div className="grid gap-6 p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:p-7">
      <div className="space-y-5">
        <h2 className="font-display text-[22px] font-bold leading-tight tracking-[-0.03em] text-ink">{e.title}</h2>
        <section>
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">What happened</h3>
          <p className="mt-1.5 text-[15.5px] leading-relaxed text-ink-2">{e.happened}</p>
        </section>
        {e.why && (
          <section>
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Why</h3>
            <p className="mt-1.5 text-[15.5px] leading-relaxed text-ink-2">{e.why}</p>
          </section>
        )}
        <section>
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">What it needs next</h3>
          <p className="mt-1.5 text-[15.5px] leading-relaxed text-ink-2">{e.needed}</p>
        </section>
        {e.links.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {e.links.map((l) => (
              <Link key={l.href} href={l.href} className="inline-flex h-9 items-center gap-1 rounded-full border border-forest/30 bg-surface-warm px-4 text-[14px] font-medium text-forest hover:border-forest">
                {l.label} <ArrowUpRight className="size-3.5" />
              </Link>
            ))}
          </div>
        )}
      </div>
      <section className="md:border-l md:border-line md:pl-7">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Evidence</h3>
        {e.evidence.length ? (
          <ul className="mt-2 space-y-2">
            {e.evidence.map((x, i) => (
              <li key={i} className="rounded-[10px] border border-line bg-surface-warm px-3 py-2 text-[14px] leading-snug text-ink-2">
                {x.href ? (
                  <a href={x.href} target="_blank" rel="noreferrer noopener" className="hover:text-forest hover:underline">
                    {x.text}
                  </a>
                ) : (
                  x.text
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[14px] text-muted">No supporting pages for this decision.</p>
        )}
      </section>
    </div>
  )
}

export function Assessments({ c }: { c: BoardCompany }) {
  const items = [
    { q: 'Technical proof', v: c.assessments.technical.status === 'VERIFIED' ? 'Verified' : c.assessments.technical.status === 'PARTIAL' ? 'Partial' : 'Not run', good: c.assessments.technical.status === 'VERIFIED', t: c.assessments.technical.text },
    { q: 'Business relevance', v: c.assessments.relevance.level.charAt(0).toUpperCase() + c.assessments.relevance.level.slice(1), good: c.assessments.relevance.level === 'strong', t: c.assessments.relevance.text },
    { q: 'Buying intent', v: c.assessments.intent.level === 'none' ? 'None observed' : c.assessments.intent.level, good: c.assessments.intent.level === 'explicit', t: c.assessments.intent.text },
  ]
  return (
    <div className="grid gap-px overflow-hidden rounded-[14px] border border-line bg-line md:grid-cols-3" data-testid="assessments">
      {items.map((x) => (
        <section key={x.q} className="bg-surface-warm p-5">
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">{x.q}</h3>
          <p className="mt-1 flex items-center gap-2 font-display text-[21px] font-bold tracking-[-0.03em] text-ink">
            <span className={cn('grid size-5 place-items-center rounded-full', x.good ? 'bg-[#ddf4ff] text-[#189bff]' : 'bg-[#eff2f7] text-[#596981]')} aria-hidden="true">
              {x.good ? <Check className="size-3" strokeWidth={3} /> : <Minus className="size-3" strokeWidth={3} />}
            </span>
            {x.v}
          </p>
          <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{x.t}</p>
        </section>
      ))}
    </div>
  )
}

export function SwitchboardDetail({ company, node, board, onPick }: { company?: BoardCompany; node?: BoardNode; board: Board; onPick: (key: string) => void }) {
  const [tab, setTab] = useState<string>('caller')
  if (!company && !node)
    return (
      <div className="rounded-[19px] border border-[#dbe6f1] bg-surface-warm p-8 text-center shadow-[0_5px_0_#dbe6f1]">
        <p className="font-display text-[20px] font-bold text-ink">Pick a company or a decision point</p>
        <p className="mt-1 text-[15px] text-muted">See what the agent did, why, and what it needs next.</p>
      </div>
    )

  if (node) {
    const members = board.companies.filter((c) => node.members.includes(c.key))
    return (
      <section className="overflow-hidden rounded-[19px] border border-[#dbe6f1] bg-surface shadow-[0_5px_0_#dbe6f1]" aria-label={`Decision: ${node.title}`} data-testid="detail-node">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-warm px-6 py-4">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Decision point</p>
            <p className="font-display text-[20px] font-bold tracking-[-0.03em] text-ink">
              {node.title} · <span className="font-normal text-muted">{node.sub}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {members.map((m) => (
              <button key={m.key} onClick={() => onPick(m.key)} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1 text-[14px] font-medium hover:border-forest">
                <Avatar c={m} size={22} /> {m.name}
              </button>
            ))}
          </div>
        </div>
        <ExplanationView e={node.explanation} />
      </section>
    )
  }

  const c = company!
  const ready = c.outcome === 'ready'
  const tabs = ready ? [['caller', 'Test answers'], ['fit', 'Why it fits'], ['email', 'Email draft'], ['journey', 'Journey']] : [['why', c.outcome === 'skipped' ? 'Why it stopped' : c.outcome === 'waiting' ? 'What it needs' : 'Why it stopped'], ['fit', 'Assessment'], ['journey', 'Journey']]
  const active = tabs.some(([k]) => k === tab) ? tab : tabs[0]![0]!

  return (
    <section className="overflow-hidden rounded-[19px] border border-[#dbe6f1] bg-surface shadow-[0_5px_0_#dbe6f1]" aria-label={`${c.name} details`} data-testid="detail-company">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-warm px-6 py-4">
        <div className="flex items-center gap-3">
          <Avatar c={c} size={34} />
          <div>
            <p className="font-display text-[20px] font-bold leading-tight tracking-[-0.03em] text-ink">{c.name}</p>
            <p className="text-[13.5px] text-muted">
              {c.domain} · {c.runLabel}
            </p>
          </div>
          <StatePill outcome={c.outcome} label={ready ? 'Ready for review' : c.outcome === 'skipped' || c.outcome === 'partial' || c.outcome === 'weak' ? `${c.stateLabel} · outreach blocked` : c.stateLabel} className="ml-1" />
        </div>
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Details">
          {tabs.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={active === k} onClick={() => setTab(k!)} className={cn('rounded-[9px] px-3.5 py-2 text-[14.5px] font-medium transition-colors', active === k ? 'bg-lime text-forest' : 'text-muted hover:bg-subtle hover:text-ink')}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {active === 'caller' && c.demo && <CallerTest answers={c.demo.answers} unsupported={c.demo.unsupported} run={c.runId} notice={c.illustrativeNotice} />}
      {active === 'fit' && (
        <div className="space-y-4 p-6 md:p-7">
          <Assessments c={c} />
          {c.rows > 0 && (
            <p className="text-[15px] text-ink-2">
              {c.pages} pages read · {c.rows} sections verified{c.stale ? ` · ${c.stale} outdated sections removed` : ''}. The three answers above are separate and never added into one score.
            </p>
          )}
          <Link href={`/prospects/${c.domain}`} className="inline-flex items-center gap-1 text-[15px] font-semibold text-forest underline underline-offset-4">
            Open the full dossier <ArrowUpRight className="size-4" />
          </Link>
        </div>
      )}
      {active === 'email' && c.email && (
        <div className="grid gap-6 p-6 md:grid-cols-[minmax(0,1fr)_260px] md:p-7">
          <article className="rounded-[14px] border border-line bg-surface-warm p-5">
            <p className="text-[13px] text-muted">Subject</p>
            <p className="font-semibold text-ink">{c.email.subject}</p>
            <p className="mt-4 whitespace-pre-line text-[15.5px] leading-relaxed text-ink-2">{c.email.body}</p>
          </article>
          <div className="space-y-3 text-[14.5px] text-ink-2">
            <p className="inline-flex items-center gap-2 rounded-full bg-lime-soft px-3 py-1 font-semibold text-forest">Unsent draft</p>
            <p>Every sentence comes from a verified fact. Edits have to pass the same checks again. SwitchSignal never sends anything.</p>
            <Link href={`/outreach?prospect=${c.domain}`} className="inline-flex h-10 items-center gap-1 rounded-full bg-forest px-4 font-medium text-white hover:bg-forest-dark">
              Review in Outreach <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
      )}
      {active === 'journey' && (
        <div className="grid gap-6 p-6 md:grid-cols-[280px_minmax(0,1fr)] md:p-7">
          <Journey steps={c.journey} />
          <p className="text-[15.5px] leading-relaxed text-ink-2">{c.summary}</p>
        </div>
      )}
      {active === 'why' && <ExplanationView e={c.explanation} />}
    </section>
  )
}

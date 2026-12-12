'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Ban, Check, Eye, Flag, Loader2, Lock, Pencil, RefreshCcw, RotateCcw, ShieldCheck, X } from 'lucide-react'
import type { CheckResult } from '../../../src/types/index.ts'
import { Button, ButtonLink } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { CopyButton } from '@/components/ui/copy-button'
import { IntentBadge, RelevanceBadge, TechnicalBadge } from '@/components/ui/status'
import { EmptyState, Notice } from '@/components/ui/states'
import { cn } from '@/lib/utils'

export interface DraftVM {
  channel: 'cold_email' | 'linkedin_connect' | 'linkedin_followup' | 'second_touch_email'
  subject: string | null
  body: string
  validation: CheckResult[]
  claims: Array<{ text: string; evidence: string }>
}

export interface OutreachProspect {
  key: string
  domain: string
  name: string
  runLabel: string
  proofStatus: string
  eligible: boolean
  reason: string
  drafts: DraftVM[]
  relevance: { level: string; why: string }
  intent: { level: string; note: string }
  technical: string
  proofPageToken: string | null
  illustrativeNotice: string | null
  proofSummary: string | null
}

const CHANNEL_LABEL: Record<DraftVM['channel'], string> = {
  cold_email: 'Cold email',
  linkedin_connect: 'LinkedIn connection',
  linkedin_followup: 'LinkedIn follow-up',
  second_touch_email: 'Second-touch email',
}
const CHECK_LABEL: Record<string, string> = {
  claim_grounding: 'Every sentence is a verified fact',
  subject_grounding: 'Subject from the approved set',
  no_hype: 'No hype or banned phrasing',
  references_sample: 'Cites the sample or proof page',
  length: 'Within the length limit',
}

type Status = 'generated' | 'edited' | 'validated' | 'marked' | 'rejected'
interface DraftState {
  subject: string | null
  body: string
  status: Status
  checks: CheckResult[]
}
const STATUS: Record<Status, [string, 'ok' | 'warn' | 'bad' | 'neutral' | 'accent']> = {
  generated: ['Generated · checks passed', 'neutral'],
  edited: ['Edited · needs revalidation', 'warn'],
  validated: ['Revalidated', 'ok'],
  marked: ['Marked for review', 'accent'],
  rejected: ['Rejected', 'bad'],
}
const KEY = 'ss.outreachReview'

export function OutreachWorkspace({ prospects }: { prospects: OutreachProspect[] }) {
  const router = useRouter()
  const params = useSearchParams()
  const selectedDomain = params.get('prospect') ?? prospects.find((p) => p.eligible)?.domain ?? prospects[0]?.domain
  const p = prospects.find((x) => x.domain === selectedDomain) ?? prospects[0]!
  const [channel, setChannel] = useState<DraftVM['channel']>('cold_email')
  const [states, setStates] = useState<Record<string, DraftState>>({})
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStates(JSON.parse(window.localStorage.getItem(KEY) ?? '{}'))
    } catch {
      /* keep defaults */
    }
  }, [])

  function persist(next: Record<string, DraftState>) {
    setStates(next)
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* storage unavailable: state lasts for this page */
    }
  }

  const draft = p.drafts.find((d) => d.channel === channel) ?? p.drafts[0]
  const sk = `${p.key}:${draft?.channel}`
  const st: DraftState | undefined = draft && (states[sk] ?? { subject: draft.subject, body: draft.body, status: 'generated', checks: draft.validation })
  const allPassed = !!st && st.checks.every((c) => c.passed)
  const original = draft && st && st.body === draft.body && st.subject === draft.subject

  const facts = useMemo(() => draft?.claims ?? [], [draft])

  function select(domain: string) {
    setEditing(false)
    setError(null)
    router.replace(`/outreach?prospect=${domain}`, { scroll: false })
  }

  async function revalidate() {
    if (!draft || !st) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/outreach/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: p.key, channel: draft.channel, subject: st.subject, body: st.body }) })
      const body = await res.json()
      if (!res.ok) setError(body.error ?? 'Validation failed to run.')
      else persist({ ...states, [sk]: { ...st, checks: body.checks, status: 'validated' } })
    } catch {
      setError('The server could not be reached. The draft stays unvalidated.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-[620px] gap-4 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_320px]">
      <nav aria-label="Prospects" className="rounded-lg border border-line bg-surface">
        <p className="border-b border-line px-3 py-2.5 text-xs font-medium text-muted">Prospects</p>
        <ul className="divide-y divide-line">
          {prospects.map((x) => {
            const active = x.domain === p.domain
            const reviewed = x.drafts.filter((d) => states[`${x.key}:${d.channel}`]?.status === 'marked').length
            return (
              <li key={x.key}>
                <button onClick={() => select(x.domain)} aria-current={active ? 'true' : undefined} className={cn('flex w-full flex-col items-start gap-1 px-3 py-2.5 text-left transition-colors', active ? 'bg-subtle' : 'hover:bg-subtle/60')}>
                  <span className="flex w-full items-center gap-2">
                    {x.eligible ? <ShieldCheck className="size-3.5 shrink-0 text-ok" /> : <Lock className="size-3.5 shrink-0 text-faint" />}
                    <span className="truncate text-[13px] font-medium text-ink">{x.name}</span>
                  </span>
                  <span className="pl-5.5 text-2xs text-muted">
                    {x.eligible ? `${x.drafts.length} drafts${reviewed ? ` · ${reviewed} marked` : ''}` : 'Blocked'} · proof {x.proofStatus.toLowerCase().replace(/_/g, ' ')}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <section className="min-w-0 rounded-lg border border-line bg-surface" aria-label="Drafts">
        {!p.eligible || !draft || !st ? (
          <EmptyState icon={Lock} title={`Outreach to ${p.name} is blocked`} className="py-20">
            <p>{p.reason}</p>
            <p className="mt-2">Drafts are only written after a verified, relevant proof. This cannot be overridden here.</p>
            {p.domain && <Link href={`/prospects/${p.domain}`} className="mt-3 inline-block font-medium text-accent hover:underline">Open the workspace to see why</Link>}
          </EmptyState>
        ) : (
          <>
            <div className="flex items-center gap-1 overflow-x-auto border-b border-line px-2" role="tablist" aria-label="Channels">
              {p.drafts.map((d) => {
                const s = states[`${p.key}:${d.channel}`]?.status ?? 'generated'
                return (
                  <button key={d.channel} role="tab" aria-selected={d.channel === draft.channel} onClick={() => { setChannel(d.channel); setEditing(false); setError(null) }} className={cn('-mb-px inline-flex h-10 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 text-[13px] font-medium', d.channel === draft.channel ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink')}>
                    {CHANNEL_LABEL[d.channel]}
                    <span className={cn('size-1.5 rounded-full', s === 'marked' ? 'bg-accent' : s === 'rejected' ? 'bg-bad' : s === 'edited' ? 'bg-warn' : 'bg-ok')} aria-label={STATUS[s][0]} />
                  </button>
                )
              })}
            </div>
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone={STATUS[st.status][1]} dot>{STATUS[st.status][0]}</Badge>
                <span className="text-xs text-muted">Draft only. SwitchSignal never sends messages.</span>
              </div>
              {draft.subject !== null && (
                <div>
                  <label htmlFor="draft-subject" className="text-xs font-medium text-muted">Subject</label>
                  <input
                    id="draft-subject"
                    value={st.subject ?? ''}
                    readOnly={!editing}
                    onChange={(e) => persist({ ...states, [sk]: { ...st, subject: e.target.value, status: 'edited', checks: st.checks.map((c) => ({ ...c, passed: false, detail: 'Not yet revalidated after editing' })) } })}
                    className={cn('mt-1 h-8 w-full rounded-md border px-2.5 text-[13px] outline-none', editing ? 'border-line-strong bg-surface focus:border-accent' : 'border-line bg-subtle/50 text-ink')}
                  />
                </div>
              )}
              <div>
                <label htmlFor="draft-body" className="text-xs font-medium text-muted">Message</label>
                <textarea
                  id="draft-body"
                  value={st.body}
                  readOnly={!editing}
                  rows={Math.max(10, Math.ceil(st.body.length / 72) + st.body.split("\n").length)}
                  onChange={(e) => persist({ ...states, [sk]: { ...st, body: e.target.value, status: 'edited', checks: st.checks.map((c) => ({ ...c, passed: false, detail: 'Not yet revalidated after editing' })) } })}
                  className={cn('mt-1 w-full resize-y rounded-md border px-3 py-2.5 text-[13.5px] leading-relaxed outline-none', editing ? 'border-line-strong bg-surface focus:border-accent' : 'border-line bg-subtle/50 text-ink')}
                />
                <p className="mt-1 text-2xs text-faint">{st.body.split(/\s+/).filter(Boolean).length} words. {'{{PROOF_URL}}'} is filled in only after the proof page is approved by a named person.</p>
              </div>
              {error && <Notice tone="bad">{error}</Notice>}
              {st.status === 'edited' && <Notice tone="warn">Editing removed the earlier approval. Revalidate before marking this draft for review.</Notice>}
              <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                <CopyButton text={(st.subject ? `Subject: ${st.subject}\n\n` : '') + st.body} label="Copy draft" />
                <Button onClick={() => setEditing((e) => !e)} disabled={st.status === 'rejected'}>
                  {editing ? <Check className="size-3.5" /> : <Pencil className="size-3.5" />}
                  {editing ? 'Done editing' : 'Edit draft'}
                </Button>
                <Button onClick={revalidate} disabled={busy || st.status === 'rejected'}>
                  {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCcw className="size-3.5" />} Revalidate
                </Button>
                {p.proofPageToken && <ButtonLink href={`/preview/${p.proofPageToken}`}><Eye className="size-3.5" />Preview proof</ButtonLink>}
                <Button
                  variant="primary"
                  disabled={!allPassed || st.status === 'edited' || st.status === 'rejected' || st.status === 'marked' || editing}
                  title={!allPassed || st.status === 'edited' ? 'Revalidate first: every check must pass' : undefined}
                  onClick={() => persist({ ...states, [sk]: { ...st, status: 'marked' } })}
                >
                  <Flag className="size-3.5" /> {st.status === 'marked' ? 'Marked for review' : 'Mark for review'}
                </Button>
                {st.status !== 'rejected' ? (
                  <Button variant="danger" onClick={() => { setEditing(false); persist({ ...states, [sk]: { ...st, status: 'rejected' } }) }}>
                    <Ban className="size-3.5" /> Reject draft
                  </Button>
                ) : null}
                {(!original || st.status !== 'generated') && (
                  <Button variant="ghost" onClick={() => { setEditing(false); const next = { ...states }; delete next[sk]; persist(next) }}>
                    <RotateCcw className="size-3.5" /> Reset to generated
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </section>

      <aside className="min-w-0 space-y-4 lg:col-span-2 xl:col-span-1" aria-label="Supporting evidence">
        <div className="rounded-lg border border-line bg-surface">
          <p className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Assessment</p>
          <dl className="space-y-2.5 px-4 py-3 text-[13px]">
            <div className="flex items-center justify-between gap-2"><dt className="text-muted">Technical proof</dt><dd><TechnicalBadge status={p.technical} /></dd></div>
            <div className="flex items-center justify-between gap-2"><dt className="text-muted">Business relevance</dt><dd><RelevanceBadge level={p.relevance.level} /></dd></div>
            <div className="flex items-center justify-between gap-2"><dt className="text-muted">Buying intent</dt><dd><IntentBadge level={p.intent.level} /></dd></div>
            <p className="text-xs leading-relaxed text-muted">{p.relevance.why}</p>
          </dl>
        </div>
        {p.eligible && st && (
          <div className="rounded-lg border border-line bg-surface">
            <p className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Validation checks</p>
            <ul className="divide-y divide-line">
              {st.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2 px-4 py-2">
                  <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full', c.passed ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad')}>{c.passed ? <Check className="size-2.5" strokeWidth={3} /> : <X className="size-2.5" strokeWidth={3} />}</span>
                  <div className="min-w-0">
                    <p className="text-[13px] text-ink">{CHECK_LABEL[c.id] ?? c.id}</p>
                    <p className="break-words text-2xs leading-relaxed text-muted">{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {p.eligible && facts.length > 0 && (
          <div className="rounded-lg border border-line bg-surface">
            <p className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Verified facts used</p>
            <ul className="divide-y divide-line">
              {facts.map((f) => (
                <li key={f.text} className="px-4 py-2.5">
                  <p className="text-xs leading-relaxed text-ink-2">{f.text}</p>
                  <p className="mt-1 text-2xs text-faint">Evidence: {f.evidence}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {p.proofPageToken && (
          <div className="rounded-lg border border-line bg-surface p-4">
            <p className="text-[13px] font-semibold text-ink">Proof page</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{p.proofSummary}</p>
            {p.illustrativeNotice && <p className="mt-2 text-2xs leading-relaxed text-warn">{p.illustrativeNotice}</p>}
            <p className="mt-2 text-xs text-muted">Status: draft. Not reachable publicly until a named person approves it.</p>
            <ButtonLink href={`/preview/${p.proofPageToken}`} size="sm" className="mt-3"><Eye className="size-3.5" />Open private preview</ButtonLink>
          </div>
        )}
      </aside>
    </div>
  )
}

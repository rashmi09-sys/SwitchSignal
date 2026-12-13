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
  const [active, setActive] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)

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
    setActive(null)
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

  const bodyText = st?.body ?? ''
  const segments = useMemo(() => splitClaims(bodyText, facts), [bodyText, facts])
  const matched = segments.filter((x) => x.claim !== null).length
  const blank = (st?.body ?? '').trim()

  return (
    <div className="grid min-h-[640px] gap-4 lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)_340px]">
      <nav aria-label="Prospects" className="self-start overflow-hidden rounded-2xl border border-line bg-surface-warm">
        <p className="border-b border-line px-4 py-3 font-mono text-[11.5px] uppercase tracking-[0.1em] text-muted">Companies</p>
        <ul className="divide-y divide-line">
          {prospects.map((x) => {
            const active = x.domain === p.domain
            const reviewed = x.drafts.filter((d) => states[`${x.key}:${d.channel}`]?.status === 'marked').length
            return (
              <li key={x.key}>
                <button onClick={() => select(x.domain)} aria-current={active ? 'true' : undefined} className={cn('flex w-full items-center gap-3 px-4 py-3 text-left transition-colors', active ? 'bg-lime-soft' : 'hover:bg-subtle/70')}>
                  <span className={cn('grid size-8 shrink-0 place-items-center rounded-full font-display text-[14px] font-bold', x.eligible ? 'bg-forest text-lime' : 'bg-sunken text-muted')}>{x.name[0]}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold text-ink">{x.name}</span>
                    <span className="flex items-center gap-1 text-[12.5px] text-muted">
                      {x.eligible ? <ShieldCheck className="size-3 text-ok" /> : <Lock className="size-3 text-faint" />}
                      {x.eligible ? `${x.drafts.length} drafts${reviewed ? ` · ${reviewed} marked` : ''}` : 'Blocked'}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <section className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface" aria-label="Drafts">
        {!p.eligible || !draft || !st ? (
          <EmptyState icon={Lock} title={`Outreach to ${p.name} is blocked`} className="py-20">
            <p>{p.reason}</p>
            <p className="mt-2">Drafts are only written after a verified, relevant proof. This cannot be overridden here.</p>
            {p.domain && <Link href={`/prospects/${p.domain}`} className="mt-3 inline-block font-medium text-forest underline underline-offset-2">Open the workspace to see why</Link>}
          </EmptyState>
        ) : (
          <>
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-line bg-surface-warm px-3 py-2.5" role="tablist" aria-label="Channels">
              {p.drafts.map((d) => {
                const s = states[`${p.key}:${d.channel}`]?.status ?? 'generated'
                const on = d.channel === draft.channel
                return (
                  <button key={d.channel} role="tab" aria-selected={on} onClick={() => { setChannel(d.channel); setEditing(false); setError(null); setActive(null) }} className={cn('inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors', on ? 'bg-forest text-white' : 'text-ink-2 hover:bg-subtle')}>
                    {CHANNEL_LABEL[d.channel]}
                    <span className={cn('size-1.5 rounded-full', s === 'marked' ? 'bg-lime' : s === 'rejected' ? 'bg-bad' : s === 'edited' ? 'bg-partial' : on ? 'bg-lime' : 'bg-ok')} aria-label={STATUS[s][0]} />
                  </button>
                )
              })}
            </div>
            <div className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone={STATUS[st.status][1]} dot>{STATUS[st.status][0]}</Badge>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-warm px-3 py-1 font-mono text-[11.5px] uppercase tracking-[0.08em] text-muted"><Ban className="size-3" /> Unsent · never sent from SwitchSignal</span>
              </div>

              <div className="overflow-hidden rounded-xl border border-line">
                <div className="space-y-2 border-b border-line bg-surface-warm px-4 py-3 text-[14px]">
                  <p className="flex gap-3"><span className="w-16 shrink-0 text-muted">To</span><span className="text-faint" title="A person chooses the recipient outside SwitchSignal">Not set</span></p>
                  {draft.subject !== null && (
                    <div className="flex items-center gap-3">
                      <label htmlFor="draft-subject" className="w-16 shrink-0 text-muted">Subject</label>
                      <input
                        id="draft-subject"
                        value={st.subject ?? ''}
                        readOnly={!editing}
                        onChange={(e) => persist({ ...states, [sk]: { ...st, subject: e.target.value, status: 'edited', checks: st.checks.map((c) => ({ ...c, passed: false, detail: 'Not yet revalidated after editing' })) } })}
                        className={cn('h-8 min-w-0 flex-1 rounded-md border px-2 font-semibold text-ink outline-none', editing ? 'border-line-strong bg-surface focus:border-forest' : 'border-transparent bg-transparent')}
                      />
                    </div>
                  )}
                </div>
                {editing ? (
                  <div className="p-3">
                    <label htmlFor="draft-body" className="sr-only">Message</label>
                    <textarea
                      id="draft-body"
                      value={st.body}
                      rows={Math.max(10, Math.ceil(st.body.length / 72) + st.body.split('\n').length)}
                      onChange={(e) => persist({ ...states, [sk]: { ...st, body: e.target.value, status: 'edited', checks: st.checks.map((c) => ({ ...c, passed: false, detail: 'Not yet revalidated after editing' })) } })}
                      className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-[15px] leading-relaxed outline-none focus:border-forest"
                    />
                  </div>
                ) : (
                  <div className="whitespace-pre-wrap px-4 py-4 text-[15px] leading-[1.7] text-ink" data-testid="draft-preview" aria-label="Message">
                    {blank ? segments.map((x, i) =>
                      x.claim === null ? (
                        <span key={i}>{x.text}</span>
                      ) : (
                        <span
                          key={i}
                          role="button"
                          tabIndex={0}
                          data-testid="claim"
                          aria-pressed={active === x.claim}
                          onClick={() => setActive(active === x.claim ? null : x.claim)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActive(active === x.claim ? null : x.claim) } }}
                          onMouseEnter={() => setHover(x.claim)}
                          onMouseLeave={() => setHover(null)}
                          className={cn('cursor-pointer rounded-[4px] underline decoration-dotted decoration-[1.5px] underline-offset-4 outline-offset-2 transition-colors [box-decoration-break:clone]', active === x.claim ? 'bg-lime decoration-forest' : hover === x.claim ? 'bg-lime-soft decoration-forest/60' : 'decoration-line-strong hover:bg-lime-soft')}
                        >
                          {x.text}
                        </span>
                      ),
                    ) : <span className="text-faint">Empty draft.</span>}
                  </div>
                )}
              </div>
              <p className="text-[12.5px] text-muted">
                {st.body.split(/\s+/).filter(Boolean).length} words · {editing ? 'Editing: claim links return after you finish.' : facts.length ? `${matched} of ${facts.length} recorded claims found word for word. Click a dotted sentence to see its evidence.` : 'No claim-level evidence recorded for this draft.'} {'{{PROOF_URL}}'} is filled in only after a named person approves the proof page.
              </p>
              {error && <Notice tone="bad">{error}</Notice>}
              {st.status === 'edited' && <Notice tone="warn">Editing removed the earlier approval. Revalidate before marking this draft for review.</Notice>}
              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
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
        {p.eligible && st && (
          <div className="overflow-hidden rounded-2xl border border-line bg-surface" data-testid="evidence-panel">
            <div className="border-b border-line bg-surface-warm px-4 py-3">
              <p className="font-display text-[17px] font-bold tracking-[-0.02em] text-ink">Evidence</p>
              <p className="text-[12.5px] text-muted">Recorded by the generator for each sentence. {matched < facts.length && !editing ? 'Sentences changed since generation have no mapping; the checks below apply to the whole message.' : ''}</p>
            </div>
            {facts.length === 0 ? (
              <p className="px-4 py-3 text-[13.5px] text-muted">This draft has no sentence-level mapping. Use the message-level checks below.</p>
            ) : (
              <ul className="divide-y divide-line">
                {facts.map((f) => {
                  const found = segments.some((x) => x.claim === f.text)
                  const on = active === f.text || hover === f.text
                  return (
                    <li key={f.text}>
                      <button type="button" disabled={!found} onClick={() => setActive(active === f.text ? null : f.text)} data-testid="evidence-item" data-active={on} className={cn('block w-full px-4 py-3 text-left transition-colors', on ? 'bg-lime-soft' : found ? 'hover:bg-subtle/60' : 'opacity-55')}>
                        <p className="line-clamp-2 text-[13px] leading-relaxed text-ink-2">{f.text}</p>
                        <p className={cn('mt-1 font-mono text-[11.5px] leading-relaxed', on ? 'text-forest' : 'text-muted')}>{found ? '↳ ' : 'Not in the current text · '}{f.evidence}</p>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
        {p.eligible && st && (
          <details key={allPassed ? 'ok' : 'failing'} open={!allPassed} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <summary className="cursor-pointer px-4 py-2.5 text-[14px] font-semibold text-ink">Message checks · {st.checks.filter((c) => c.passed).length}/{st.checks.length} passed</summary>
            <ul className="divide-y divide-line">
              {st.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2 px-4 py-2">
                  <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full', c.passed ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad')}>{c.passed ? <Check className="size-2.5" strokeWidth={3} /> : <X className="size-2.5" strokeWidth={3} />}</span>
                  <div className="min-w-0">
                    <p className="text-[13px] text-ink">{CHECK_LABEL[c.id] ?? c.id}</p>
                    <p className="break-words text-[12px] leading-relaxed text-muted">{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-[14px] font-semibold text-ink">Assessment</p>
          <dl className="mt-2 space-y-2 text-[13px]">
            <div className="flex items-center justify-between gap-2"><dt className="text-muted">Technical proof</dt><dd><TechnicalBadge status={p.technical} /></dd></div>
            <div className="flex items-center justify-between gap-2"><dt className="text-muted">Business relevance</dt><dd><RelevanceBadge level={p.relevance.level} /></dd></div>
            <div className="flex items-center justify-between gap-2"><dt className="text-muted">Buying intent</dt><dd><IntentBadge level={p.intent.level} /></dd></div>
          </dl>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{p.relevance.why}</p>
        </div>
        {p.proofPageToken && (
          <div className="rounded-2xl bg-forest p-4 text-white">
            <p className="text-[14px] font-semibold">Proof page</p>
            <p className="mt-1 text-[13px] leading-relaxed text-white/75">{p.proofSummary}</p>
            {p.illustrativeNotice && <p className="mt-2 text-[12px] leading-relaxed text-lime/90">{p.illustrativeNotice}</p>}
            <p className="mt-2 text-[12.5px] text-white/70">Draft until a named person approves it. The public link returns 404 until then.</p>
            <ButtonLink href={`/preview/${p.proofPageToken}`} size="sm" variant="lime" className="mt-3"><Eye className="size-3.5" />Open private preview</ButtonLink>
          </div>
        )}
      </aside>
    </div>
  )
}

/** Splits a message into recorded claims (exact text matches) and everything else. Never invents a mapping. */
function splitClaims(body: string, claims: Array<{ text: string }>): Array<{ text: string; claim: string | null }> {
  const hits: Array<{ at: number; text: string }> = []
  for (const c of claims) {
    const at = body.indexOf(c.text)
    if (at >= 0 && !hits.some((h) => at < h.at + h.text.length && h.at < at + c.text.length)) hits.push({ at, text: c.text })
  }
  hits.sort((a, b) => a.at - b.at)
  const out: Array<{ text: string; claim: string | null }> = []
  let i = 0
  for (const h of hits) {
    if (h.at > i) out.push({ text: body.slice(i, h.at), claim: null })
    out.push({ text: h.text, claim: h.text })
    i = h.at + h.text.length
  }
  if (i < body.length) out.push({ text: body.slice(i), claim: null })
  return out
}

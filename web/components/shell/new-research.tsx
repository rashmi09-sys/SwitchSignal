'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CircleCheck, CircleX, FileUp, Loader2, Lock, Search, ShieldCheck, Sparkles, Square } from 'lucide-react'
import { Modal } from '@/components/ui/sheet'
import { Button, ButtonLink } from '@/components/ui/button'
import { matchIcp, buildDiscoveryQuery, SUGGESTED_ICPS, ICP_LABEL, type IcpFit } from '../../../src/lib/discovery/icp.ts'
import { Notice } from '@/components/ui/states'
import { cn } from '@/lib/utils'
import { track, trackOnce } from '@/lib/analytics'
import { OlostepLink } from '@/components/analytics/olostep-link'

export interface ResearchContext {
  mode: 'captured' | 'live'
  modeReason: string
  known: Array<{ domain: string; name: string; state: string }>
  estimate: { credits: number; basis: string }
  budget: { maxPerRun: number; maxPerProspect: number }
  candidates?: Array<{ name: string; domain: string; rank: number }>
  candidateSource?: string
  /** Saved directory rows (one-line descriptions) used for ICP matching in saved mode. */
  directory?: Array<{ name: string; domain: string | null; oneLiner: string | null }>
  /** Public evaluation mode: live runs without an operator token, from a shared persistent budget. */
  evaluation?: boolean
  /** Visitors can connect their own Olostep key on this server. */
  ownKey?: boolean
  /** Olostep signup link: OLOSTEP_REFERRAL_URL, or the signup page with SwitchSignal UTM tags. */
  signupUrl?: string
  /** Live web search is offered (off until its real price is confirmed). */
  liveSearch?: boolean
}

/** Opens the New Research dialog from anywhere, optionally with a website filled in. */
export function openNewResearch(website?: string) {
  window.dispatchEvent(new CustomEvent('ss:new-research', { detail: { website } }))
}

export function domainOf(input: string): string | null {
  const t = input.trim().replace(/^["']|["']$/g, '')
  if (!t) return null
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    if (!u.hostname.includes('.') || /\s/.test(t)) return null
    return u.hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
}

/** Every distinct domain in pasted text or a CSV, in order. Formula-like cells are ignored. */
export function domainsIn(text: string): string[] {
  const out: string[] = []
  for (const cell of text.split(/[\n,;\t]+/)) {
    const c = cell.trim()
    if (!c || /^[=+@-]/.test(c)) continue
    const d = domainOf(c)
    if (d && !out.includes(d)) out.push(d)
  }
  return out
}

type Step = { domain: string; status: 'queued' | 'running' | 'done' | 'error' | 'cancelled'; note?: string }
type LiveResult = { ok: true; domain?: string; state: string; summary: string; technical: string; relevance: string; intent: string; credits: string; rows?: number; outreach?: { eligible: boolean; reason: string; drafts: Array<{ label: string; channel: string; subject: string | null; body: string; passed: boolean }> } | null } | { ok: false; error: string }
type EvalStatus = { evaluation: boolean; total?: number; spent?: number; remaining?: number; perRun?: number; busy?: boolean; error?: string }
type Source = 'demo' | 'shared' | 'own'
type OwnStatus = { available: boolean; connected: boolean; credits?: number; allowUsage?: boolean | null; error?: string }
export const OLOSTEP_SIGNUP = 'https://www.olostep.com/auth?utm_source=switchsignal&utm_medium=referral&utm_campaign=agents_at_work'
type WebFound = { domain: string; title: string | null; description: string | null; fit: IcpFit | null }
const LIMITS = [5, 10, 20] as const

export function NewResearchDialog({ open, onOpenChange, ctx }: { open: boolean; onOpenChange: (o: boolean) => void; ctx: ResearchContext }) {
  const [goal, setGoal] = useState<'find' | 'prove'>('prove')
  const [seller, setSeller] = useState('')
  const [icp, setIcp] = useState('')
  const [prefs, setPrefs] = useState({ industry: '', geography: '', companySize: '', buyerRole: '', exclusions: '' })
  const [found, setFound] = useState<Array<{ name: string; domain: string | null; oneLiner: string | null; fit: IcpFit }> | null>(null)
  const [limit, setLimit] = useState<number>(5)
  const [custom, setCustom] = useState(false)
  const [website, setWebsite] = useState('')
  const [token, setToken] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [steps, setSteps] = useState<Step[]>([])
  const [running, setRunning] = useState(false)
  const [last, setLast] = useState<LiveResult | null>(null)
  const cancel = useRef(false)
  const [evalStatus, setEvalStatus] = useState<EvalStatus | null>(null)
  const [web, setWeb] = useState<{ query: string; items: WebFound[]; credits: string } | { error: string } | null>(null)
  const [webRunning, setWebRunning] = useState(false)
  const [source, setSource] = useState<Source>(ctx.evaluation && ctx.mode === 'live' ? 'shared' : 'demo')
  const [own, setOwn] = useState<OwnStatus | null>(null)
  const [keyInput, setKeyInput] = useState('')
  const [keyBusy, setKeyBusy] = useState(false)
  const [keyError, setKeyError] = useState<string | null>(null)
  const refreshOwn = () => { if (ctx.ownKey) fetch('/api/own-key', { cache: 'no-store' }).then((r) => r.json()).then(setOwn).catch(() => setOwn({ available: true, connected: false, error: 'Could not check your key status.' })) }
  async function connectKey() {
    setKeyBusy(true)
    setKeyError(null)
    try {
      const res = await fetch('/api/own-key', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ apiKey: keyInput }) })
      const b = await res.json()
      if (res.ok) {
        setOwn({ available: true, ...b })
        track('Personal key connected')
      }
      else setKeyError(b.error ?? `Request failed (${res.status})`)
    } catch {
      setKeyError('The server could not be reached. Nothing was saved.')
    }
    setKeyInput('')
    setKeyBusy(false)
  }
  async function disconnectKey() {
    await fetch('/api/own-key', { method: 'DELETE' }).catch(() => {})
    setOwn({ available: true, connected: false })
    setConfirm(false)
  }
  const refreshEval = () => { if (ctx.evaluation) fetch('/api/eval', { cache: 'no-store' }).then((r) => r.json()).then(setEvalStatus).catch(() => setEvalStatus({ evaluation: true, error: 'Budget unavailable' })) }

  useEffect(() => {
    const onOpen = (e: Event) => {
      const w = (e as CustomEvent<{ website?: string }>).detail?.website
      if (w !== undefined) setWebsite(w)
      if (w) setGoal('prove')
      setSteps([])
      setLast(null)
      setConfirm(false)
      refreshEval()
    }
    window.addEventListener('ss:new-research', onOpen)
    return () => window.removeEventListener('ss:new-research', onOpen)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) { refreshEval(); refreshOwn() } }, [open])

  const knownOf = (d: string) => ctx.known.find((k) => k.domain === d)
  const sellerDomain = domainOf(seller)
  const candidates = (found ?? []).filter((f) => f.domain).map((f) => ({ name: f.name, domain: f.domain! }))
  const profile = { sellerWebsite: seller.trim(), icp: icp.trim(), prefs }
  function discover() {
    if (!icp.trim()) return
    track('ICP submitted', { search: 'saved', prefs: Object.values(prefs).some((v) => v.trim()) })
    const rows = (ctx.directory ?? []).map((r) => ({ ...r, fit: matchIcp(r.oneLiner ?? '', profile) }))
    const rank = { match: 0, partial: 1, unknown: 2, not_a_match: 3 } as const
    setFound(rows.filter((r) => r.fit.verdict === 'match' || r.fit.verdict === 'partial').sort((a, b) => rank[a.fit.verdict] - rank[b.fit.verdict]).slice(0, limit))
  }
  const typed = domainsIn(website)
  const invalid = website.trim() !== '' && typed.length === 0
  const targets = goal === 'find' ? candidates.map((c) => c.domain) : typed
  const evalMode = !!ctx.evaluation && ctx.mode === 'live'
  const sharedEval = source === 'shared' && evalMode
  const fresh = targets.filter((d) => !knownOf(d)).slice(0, sharedEval ? 1 : undefined)
  const single = goal === 'prove' && typed.length === 1 ? typed[0]! : null
  const singleKnown = single ? knownOf(single) : undefined
  const estimate = fresh.length * ctx.estimate.credits
  const ceiling = fresh.length * ctx.budget.maxPerProspect
  const ready = source === 'shared' ? ctx.mode === 'live' : source === 'own' ? !!own?.connected : false
  const inline = source === 'own' || evalMode

  async function onCsv(f: File | undefined) {
    if (!f) return
    const text = await f.text()
    setWebsite(domainsIn(text).join('\n'))
  }

  async function runAll() {
    cancel.current = false
    setRunning(true)
    let list: Step[] = fresh.map((d) => ({ domain: d, status: 'queued' }))
    const set = (i: number, patch: Partial<Step>, rest?: Partial<Step>) => {
      list = list.map((x, j) => (j === i ? { ...x, ...patch } : rest && j > i ? { ...x, ...rest } : x))
      setSteps(list)
    }
    setSteps(list)
    for (let i = 0; i < list.length; i++) {
      if (cancel.current) {
        set(i, { status: 'cancelled' }, { status: 'cancelled' })
        break
      }
      set(i, { status: 'running' })
      try {
        const res = await fetch('/api/research', {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(source === 'shared' && !evalMode ? { 'x-switchsignal-operator': token } : {}) },
          body: JSON.stringify({ website: list[i]!.domain, confirmMaxCredits: ctx.budget.maxPerProspect, source }),
        })
        const body = await res.json()
        const r: LiveResult = res.ok ? { ok: true, ...body } : { ok: false, error: body.error ?? `Request failed (${res.status})` }
        setLast(r)
        if (r.ok) {
          track('Research completed', { source, state: String(r.state) })
          if (r.technical === 'VERIFIED') track('Proof verified', { source })
          if (r.outreach?.drafts.length) track('Outreach generated', { data: 'live', source })
          if (source === 'own') trackOnce('First personal-key research', 'ss-own-first')
        }
        if (r.ok && source === 'own' && typeof body.balance === 'number') setOwn((o) => (o ? { ...o, credits: body.balance } : o))
        if (r.ok) set(i, { status: 'done', note: `${r.state.replace(/_/g, ' ').toLowerCase()} · ${r.credits}` })
        else if (res.status >= 400 && res.status < 500) {
          set(i, { status: 'error', note: r.error }, { status: 'cancelled', note: 'Stopped after a refused request' })
          break
        } else set(i, { status: 'error', note: r.error })
      } catch {
        set(i, { status: 'error', note: 'The server could not be reached. Check Credits before retrying.' })
      }
    }
    setRunning(false)
    refreshEval()
  }

  async function webDiscover() {
    setWebRunning(true)
    setWeb(null)
    try {
      const res = await fetch('/api/discover', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ profile, limit, confirmMaxCredits: 15, source }), ...(source === 'shared' && !evalMode ? { headers: { 'content-type': 'application/json', 'x-switchsignal-operator': token } } : {}) })
      const b = await res.json()
      if (!res.ok) setWeb({ error: b.error ?? `Request failed (${res.status})` })
      else if (source === 'own' && typeof b.balance === 'number') setOwn((o) => (o ? { ...o, credits: b.balance } : o))
      if (res.ok) track('ICP submitted', { search: 'live', source })
      if (res.ok) track('Live search completed', { source, results: (b.candidates ?? []).length })
      if (res.ok) setWeb({ query: b.query, credits: b.credits, items: (b.candidates ?? []).slice(0, limit).map((c: { domain: string; title: string | null; description: string | null }) => ({ ...c, fit: b.fit?.[c.domain] ?? null })) })
    } catch {
      setWeb({ error: 'The server could not be reached. Nothing more was run.' })
    }
    setWebRunning(false)
    refreshEval()
  }

  const pill = 'h-10 w-full rounded-full border border-line-strong bg-white px-4 text-[14.5px] outline-none placeholder:text-faint focus:border-electric focus:ring-2 focus:ring-electric/15'

  return (
    <Modal open={open} onOpenChange={(o) => { if (!running) onOpenChange(o) }} title="What would you like to find?" description="Nothing is sent from SwitchSignal.">
      <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
        <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Research goal">
          {([
            ['find', 'A', 'Find new customers', 'Your website → prospects', Search],
            ['prove', 'B', 'Prove value to a prospect', 'Websites or CSV → proof', Sparkles],
          ] as const).map(([id, letter, title, text, Icon]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={goal === id}
              disabled={running}
              onClick={() => { setGoal(id); setLast(null); setSteps([]) }}
              className={cn('rounded-[14px] border p-3.5 text-left transition-colors', goal === id ? 'border-electric bg-[#eff8ff] shadow-[inset_3px_0_#189bff]' : 'border-line bg-white hover:border-[#9fc7ea]')}
            >
              <span className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[1.6px] text-[#526986]"><Icon className="size-3.5 text-electric" /> Option {letter}</span>
              <span className="mt-1.5 block font-display text-[17px] font-bold tracking-[-0.02em] text-ink">{title}</span>
              <span className="mt-0.5 block text-[13px] text-muted">{text}</span>
            </button>
          ))}
        </div>

        <div className="space-y-2" data-testid="source">
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Data source">
            <span className="mr-1 text-[13px] text-muted">Run with</span>
            {([
              ['demo', 'Saved demo', true],
              ['shared', 'Hackathon credits', ctx.mode === 'live'],
              ['own', 'Your Olostep key', !!ctx.ownKey],
            ] as const).map(([id, l, on]) => on && (
              <button key={id} type="button" role="radio" aria-checked={source === id} disabled={running || webRunning} onClick={() => { setSource(id); setConfirm(false); setLast(null); setSteps([]); setWeb(null) }} className={cn('h-8 rounded-full px-3.5 text-[13px] font-bold', source === id ? 'bg-navy text-white' : 'bg-[#f1f7fc] text-[#30496c]')}>{l}</button>
            ))}
          </div>
          <div className="rounded-[12px] border border-[#bfe0ff] bg-[#f2f9ff] px-3 py-2 text-[12.5px]" data-testid="source-status" aria-live="polite">
            {source === 'demo' && <span className="text-ink-2"><b className="text-[#0c4f9c]">Saved demo</b> · no credentials · nothing is spent. Only companies with saved results open.</span>}
            {sharedEval && ((evalStatus?.remaining !== undefined && evalStatus.remaining < ctx.budget.maxPerProspect) || steps.some((x) => /per visitor|used up/.test(x.note ?? '')) || (!!web && 'error' in web && /per visitor|used up/.test(web.error))) && (
              <span className="mb-1 block text-ink-2" data-testid="credit-limit">{evalStatus?.remaining !== undefined && evalStatus.remaining < ctx.budget.maxPerProspect ? 'Hackathon credits are used up for now.' : 'You have reached today’s limit for hackathon credits.'} <OlostepLink to="signup" from="credit-limit" className="font-bold text-[#115795] hover:underline">Continue with your own Olostep account ↗</OlostepLink>{ctx.ownKey && <> then <button type="button" onClick={() => setSource('own')} className="font-bold text-[#115795] hover:underline">connect your key</button></>}.</span>
            )}
            {source === 'shared' && (evalMode ? (
              <span className="flex flex-wrap items-center justify-between gap-2" data-testid="eval-budget">
                <span className="font-semibold text-[#0c4f9c]">Hackathon credits · real Olostep calls</span>
                <span className="text-ink-2">{evalStatus?.remaining !== undefined ? <><b>{evalStatus.remaining}</b> of {evalStatus.total} shared credits left · up to {ctx.budget.maxPerProspect} per run{evalStatus.busy ? ' · a run is in progress' : ''}</> : evalStatus?.error ? 'Budget unavailable, live runs are paused' : 'Checking budget…'}</span>
              </span>
            ) : <span className="text-ink-2"><b className="text-[#0c4f9c]">Hackathon credits</b> · operator runs, token required.</span>)}
            {source === 'own' && (own?.connected ? (
              <span className="flex flex-wrap items-center justify-between gap-2" data-testid="own-key-status">
                <span className="font-semibold text-[#0c4f9c]">Your Olostep key · connected</span>
                <span className="text-ink-2">{own.credits !== undefined ? <><b>{own.credits}</b> credits on your Olostep account</> : own.error ?? 'Balance unavailable'} · up to {ctx.budget.maxPerProspect} per run · <button type="button" onClick={disconnectKey} disabled={running || webRunning} className="font-bold text-[#115795] hover:underline">Disconnect</button></span>
              </span>
            ) : (
              <span className="block space-y-2" data-testid="own-key-connect">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#0c4f9c]">Use your own Olostep credits</span>
                  <OlostepLink to="signup" from="new-research-signup" testId="olostep-signup" className="inline-flex items-center gap-1 rounded-full bg-electric px-3 py-1 text-[12.5px] font-bold text-white hover:opacity-90">Get 500 free Olostep credits <ArrowRight className="size-3" /></OlostepLink>
                </span>
                <span className="flex gap-2">
                  <input type="password" aria-label="Olostep API key" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder="Paste your Olostep API key" autoComplete="off" spellCheck={false} className="h-8 min-w-0 flex-1 rounded-full border border-line-strong bg-white px-3 text-[13px] outline-none focus:border-electric" />
                  <Button type="button" size="sm" variant="primary" disabled={keyBusy || keyInput.trim().length < 16} onClick={() => { track('Connect Olostep clicked'); connectKey() }} data-testid="own-key-connect-btn">{keyBusy && <Loader2 className="size-3.5 animate-spin" />} Connect</Button>
                </span>
                {keyError && <span className="block text-bad" role="alert">{keyError}</span>}
                <span className="block text-[12px]">Already have an account? <OlostepLink to="dashboard" from="api-key" testId="olostep-api-key" className="font-bold text-[#115795] hover:underline">Get your Olostep API key ↗</OlostepLink></span>
                <span className="block text-[11.5px] text-muted">No credit card required, per Olostep’s pricing. Your key is checked with Olostep on our server and kept only in an encrypted cookie for this browser session (2 hours). It is never stored, logged or shown, and your runs never use the shared hackathon credits.</span>
              </span>
            ))}
          </div>
        </div>

        {goal === 'find' ? (
          <div className="space-y-3">
            <div>
              <label htmlFor="nr-seller" className="text-[13px] font-medium text-ink-2">Your website</label>
              <input id="nr-seller" value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="e.g. olostep.com" autoComplete="off" className={cn('mt-1', pill)} />
            </div>
            <div>
              <label htmlFor="nr-icp" className="text-[13px] font-medium text-ink-2">Who are your ideal customers?</label>
              <textarea id="nr-icp" value={icp} onChange={(e) => { setIcp(e.target.value); setFound(null) }} rows={2} placeholder="e.g. AI voice agent companies serving healthcare and real estate businesses" className="mt-1 w-full resize-none rounded-[14px] border border-line-strong bg-white px-3.5 py-2 text-[14px] outline-none focus:border-electric" />
              {(SUGGESTED_ICPS[sellerDomain ?? ''] ?? []).length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Suggested customer profiles">
                  {SUGGESTED_ICPS[sellerDomain!]!.map((x) => (
                    <button key={x} type="button" onClick={() => { setIcp(x); setFound(null) }} className={cn('rounded-full border px-2.5 py-1 text-[12px] hover:border-electric', icp === x ? 'border-electric bg-[#e8f4ff] text-[#0c4f9c]' : 'border-line text-ink-2')}>{x}</button>
                  ))}
                  <span className="w-full text-[11.5px] text-muted">Suggested starting points for {sellerDomain}, editable. Your website was not analysed live.</span>
                </div>
              )}
            </div>
            <details className="rounded-[12px] border border-line px-3 py-2">
              <summary className="text-[13px] font-medium text-ink-2">Targeting preferences (optional)</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {([['industry', 'Industry'], ['geography', 'Geography'], ['companySize', 'Company size'], ['buyerRole', 'Target buyer role'], ['exclusions', 'Exclusions (comma-separated)']] as const).map(([k, l]) => (
                  <label key={k} className="text-[12px] text-muted">{l}
                    <input value={prefs[k]} onChange={(e) => { setPrefs({ ...prefs, [k]: e.target.value }); setFound(null) }} className="mt-0.5 h-8 w-full rounded-md border border-line-strong px-2.5 text-[13px] text-ink outline-none focus:border-electric" />
                  </label>
                ))}
              </div>
              <p className="mt-1.5 text-[11.5px] text-muted">Size and geography are only used when a website states them; otherwise they stay unknown.</p>
            </details>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Prospect limit">
              <span className="mr-1 text-[13px] text-muted">Prospects</span>
              {LIMITS.map((n) => (
                <button key={n} type="button" aria-pressed={!custom && limit === n} onClick={() => { setCustom(false); setLimit(n) }} className={cn('h-8 rounded-full px-3.5 text-[13px] font-bold', !custom && limit === n ? 'bg-navy text-white' : 'bg-[#f1f7fc] text-[#30496c]')}>{n}</button>
              ))}
              <button type="button" aria-pressed={custom} onClick={() => setCustom(true)} className={cn('h-8 rounded-full px-3.5 text-[13px] font-bold', custom ? 'bg-navy text-white' : 'bg-[#f1f7fc] text-[#30496c]')}>Custom</button>
              {custom && <input aria-label="Custom prospect limit" type="number" min={1} max={50} value={limit} onChange={(e) => setLimit(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} className="h-8 w-20 rounded-full border border-line-strong px-3 text-[13px]" />}
            </div>
            <Button variant="primary" type="button" disabled={!icp.trim()} onClick={discover} data-testid="nr-discover">
              <Search className="size-3.5" /> Discover
            </Button>
            {ready && ctx.liveSearch && (
              <Button type="button" disabled={!icp.trim() || webRunning || (sharedEval && (evalStatus?.remaining ?? 0) < 15) || (source === 'shared' && !evalMode && token.length < 24)} onClick={webDiscover} data-testid="nr-web-discover" className="ml-2">
                {webRunning ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} Search the live web · 15 credits
              </Button>
            )}
            {web && ('error' in web ? (
              <p className="text-[12.5px] text-bad" role="alert">{web.error}</p>
            ) : (
              <div className="space-y-2" data-testid="nr-web-results">
                <p className="text-[12px] text-muted">Live Olostep search for “{web.query}” · {web.items.length} {web.items.length === 1 ? "company" : "companies"} · {web.credits}. Fit is judged from the search snippet only.</p>
                <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-[12px] border border-line text-[13px]" aria-label="Live discovery results">
                  {web.items.length === 0 && <li className="px-3 py-2 text-muted">The search returned no new company websites.</li>}
                  {web.items.map((c) => (
                    <li key={c.domain} className="px-3 py-2">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate"><span className="font-semibold text-ink">{c.title ?? c.domain}</span> <span className="text-muted">{c.domain}</span></span>
                        {c.fit && <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold', c.fit.verdict === 'match' ? 'bg-[#e1f0ff] text-[#0c4f9c]' : 'bg-[#f1f5f9] text-[#455c78]')}>{ICP_LABEL[c.fit.verdict]}</span>}
                      </div>
                      {c.fit && <p className="text-[12px] text-muted">{c.fit.reason} Buyer: {c.fit.suggestedBuyerRole}.</p>}
                      <button type="button" onClick={() => { setGoal('prove'); setWebsite(c.domain); setSteps([]); setLast(null) }} className="text-[12px] font-bold text-[#115795]">Prove value to {c.domain} →</button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {found && (
              <div className="space-y-2" data-testid="nr-results">
                <p className="text-[12px] text-muted">{found.length} of {(ctx.directory ?? []).length} saved companies match · compared with their one-line descriptions · not a live web search. Live discovery searches Olostep for: “{buildDiscoveryQuery(profile)}”</p>
                <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-[12px] border border-line text-[13px]" aria-label="ICP matches">
                  {found.length === 0 && <li className="px-3 py-2 text-muted">No saved company matches this profile. Try broader wording.</li>}
                  {found.map((f) => {
                    const k = f.domain ? knownOf(f.domain) : undefined
                    return (
                      <li key={f.name} className="px-3 py-2">
                        <div className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate"><span className="font-semibold text-ink">{f.name}</span> <span className="text-muted">{f.domain}</span></span>
                          <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold', f.fit.verdict === 'match' ? 'bg-[#e1f0ff] text-[#0c4f9c]' : 'bg-[#f1f5f9] text-[#455c78]')}>{ICP_LABEL[f.fit.verdict]}</span>
                        </div>
                        <p className="text-[12px] text-muted">{f.fit.reason} Buyer: {f.fit.suggestedBuyerRole}.{f.fit.unknown.length ? ` Unknown: ${f.fit.unknown.join(', ')}.` : ''}</p>
                        {k && <Link href={`/prospects/${k.domain}`} onClick={() => onOpenChange(false)} className="text-[12px] font-bold text-[#115795]">Already researched ↗</Link>}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-end justify-between gap-2">
              <label htmlFor="nr-website" className="text-[13px] font-medium text-ink-2">Prospect websites</label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-[12.5px] font-bold text-[#115795]" title="Upload a CSV with a domain or website column">
                <FileUp className="size-3.5" /> CSV
                <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" aria-label="Upload CSV" onChange={(e) => onCsv(e.target.files?.[0])} />
              </label>
            </div>
            <textarea
              id="nr-website"
              value={website}
              onChange={(e) => { setWebsite(e.target.value); setLast(null) }}
              placeholder="e.g. rezora.io (one per line)"
              rows={website.includes('\n') ? 4 : 1}
              autoComplete="off"
              className="w-full resize-y rounded-[18px] border border-line-strong bg-white px-4 py-2.5 text-[14.5px] outline-none placeholder:text-faint focus:border-electric focus:ring-2 focus:ring-electric/15"
            />
            {invalid && <p className="text-xs text-bad">Enter a public website address, for example rezora.io.</p>}
            {singleKnown && (
              <Notice tone="ok" icon={ShieldCheck} title={`${singleKnown.name} already has captured results`}>
                <ButtonLink href={`/prospects/${singleKnown.domain}`} variant="secondary" size="sm" className="mt-1" onClick={() => onOpenChange(false)}>
                  Open {singleKnown.name} <ArrowRight className="size-3.5" />
                </ButtonLink>
              </Notice>
            )}
            {typed.length > 1 && <p className="text-[12.5px] text-muted">{typed.length} websites · {typed.filter((d) => knownOf(d)).length} already researched{sharedEval ? ' · hackathon credits run the first new one only' : ''}</p>}
          </div>
        )}

        {targets.length > 0 && (
          <>
            <dl className="grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-4" aria-label="Cost">
              {[
                ['Workflow', goal === 'find' ? 'Find' : 'Prove'],
                ['Prospects', `${fresh.length} new`],
                ['Estimate (worst case)', `${estimate} credits`],
                ['Spending limit', `${ceiling} credits`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-[12px] border border-line bg-[#f7faff] px-3 py-2">
                  <dt className="text-[11.5px] text-muted">{k}</dt>
                  <dd className="font-display text-[16px] font-bold text-ink">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex items-center justify-between rounded-[12px] border border-line px-3 py-2 text-[13px]">
              <span className="text-muted">Actual spend</span>
              <span className="font-bold text-ink">{last?.ok ? last.credits : 'None yet'}</span>
            </div>
          </>
        )}

        {fresh.length > 0 && !ready && (
          <Notice tone="neutral" icon={Lock} title={source === 'own' ? 'Connect your Olostep key to run this' : 'No saved results for this company'}>
            <p>{fresh.length === 1 ? `Researching ${fresh[0]}` : `Researching ${fresh.length} companies`} needs a live Olostep run ({ctx.estimate.basis}, per company).{source === 'demo' && (ctx.mode === 'live' || ctx.ownKey) ? ' Choose Hackathon credits or Your Olostep key above.' : ''} Nothing was run and nothing was spent.</p>
            {!(ctx.mode === 'live' || ctx.ownKey) && (
              <Link href="/settings#data-mode" className="mt-1 inline-flex items-center gap-1 font-medium text-[#115795] hover:underline" onClick={() => onOpenChange(false)}>
                How to enable live research <ArrowRight className="size-3" />
              </Link>
            )}
          </Notice>
        )}

        {fresh.length > 0 && ready && (
          <div className="space-y-3 rounded-[14px] border border-line p-3">
            <label className="flex items-start gap-2 text-[13px] text-ink-2">
              <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5 accent-[#06142f]" disabled={running} />
              I approve spending up to {ceiling} {source === 'own' ? 'of your own ' : ''}Olostep credits ({ctx.budget.maxPerProspect} per company, {fresh.length} {fresh.length === 1 ? 'company' : 'companies'}). Runs one at a time.
            </label>
            {source === 'shared' && !evalMode && <details className="rounded-[10px] bg-[#f7faff] px-3 py-2" open={token.length ? true : undefined}>
              <summary className="cursor-pointer text-[13px] font-medium text-ink-2">Advanced settings</summary>
              <div className="mt-2 space-y-2">
                <label htmlFor="nr-token" className="text-xs font-medium text-ink-2">Operator token</label>
                <input id="nr-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" className="h-8 w-full rounded-md border border-line-strong px-2.5 text-[13px] outline-none focus:border-electric" />
                <p className="text-xs text-muted">Server limits: {ctx.budget.maxPerRun} per run, {ctx.budget.maxPerProspect} per company.</p>
              </div>
            </details>}
            {inline && <p className="text-[12px] text-muted">{source === 'own' ? 'Uses your key and your credits. ' : ''}Runs the real pipeline: scrape, map, page selection and verification. Results appear here and are not saved. No outreach is sent.</p>}
            <div className="flex gap-2">
              <Button variant="primary" data-testid="nr-run-live" disabled={!confirm || running || (source === 'shared' && !evalMode && token.length < 24) || (sharedEval && (evalStatus?.remaining === undefined || evalStatus.remaining < ctx.budget.maxPerProspect))} onClick={runAll}>
                {running && <Loader2 className="size-3.5 animate-spin" />}
                {running ? 'Running live research' : fresh.length === 1 ? 'Run live research' : `Run live research on ${fresh.length}`}
              </Button>
              {running && <Button onClick={() => { cancel.current = true }}><Square className="size-3.5" /> Cancel after this one</Button>}
            </div>
          </div>
        )}

        {steps.length > 0 && (
          <ol className="divide-y divide-line rounded-[12px] border border-line text-[13px]" aria-label="Execution progress" aria-live="polite">
            {steps.map((s) => (
              <li key={s.domain} className="flex items-start gap-2.5 px-3 py-2">
                {s.status === 'running' ? <Loader2 className="mt-0.5 size-4 animate-spin text-electric" /> : s.status === 'done' ? <CircleCheck className="mt-0.5 size-4 text-[#075798]" /> : s.status === 'error' ? <CircleX className="mt-0.5 size-4 text-bad" /> : <span className="mt-1.5 size-2 rounded-full bg-[#c9d8e8]" />}
                <span className="min-w-0">
                  <span className="font-semibold text-ink">{s.domain}</span> <span className="text-muted">{s.status}</span>
                  {s.note && <span className="block text-[12px] text-muted">{s.note}</span>}
                  {s.status === 'done' && inline && last?.ok && (
                    <span className="mt-1 block rounded-[10px] bg-[#f7faff] px-2.5 py-2 text-[12.5px] text-ink-2" data-testid="nr-live-result">
                      <span className="block">{last.summary}</span>
                      <span className="mt-1 block text-muted">Proof check: {last.technical.replace(/_/g, ' ').toLowerCase()} · relevance: {last.relevance} · intent: {last.intent}{last.rows !== undefined ? ` · ${last.rows} verified sections` : ''}</span>
                      {last.outreach && last.outreach.drafts.length > 0 && (
                        <details className="mt-1.5" data-testid="nr-live-outreach">
                          <summary className="cursor-pointer font-semibold text-[#115795]">{last.outreach.drafts.length} unsent outreach drafts · {last.outreach.drafts.filter((d) => d.passed).length} pass every check · nothing is sent</summary>
                          <p className="mt-1 whitespace-pre-line text-ink-2">{last.outreach.drafts[0]!.subject ? <b className="block">{last.outreach.drafts[0]!.subject}</b> : null}{last.outreach.drafts[0]!.body}</p>
                        </details>
                      )}
                      {last.outreach && !last.outreach.drafts.length && <span className="mt-1 block text-muted">Outreach: {last.outreach.reason}</span>}
                    </span>
                  )}
                  {s.status === 'done' && !inline && <Link href={`/prospects/${s.domain}`} onClick={() => onOpenChange(false)} className="block text-[12px] font-bold text-[#115795]">Open the live result ↗</Link>}
                </span>
              </li>
            ))}
          </ol>
        )}

      </form>
    </Modal>
  )
}

'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, Info, Loader2, Lock, Search, ShieldCheck, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Modal } from '@/components/ui/sheet'
import { Button, ButtonLink } from '@/components/ui/button'
import { Notice } from '@/components/ui/states'

export interface ResearchContext {
  mode: 'captured' | 'live'
  modeReason: string
  known: Array<{ domain: string; name: string; state: string }>
  estimate: { credits: number; basis: string }
  budget: { maxPerRun: number; maxPerProspect: number }
}

/** Opens the New Research dialog from anywhere, optionally with a website filled in. */
export function openNewResearch(website?: string) {
  window.dispatchEvent(new CustomEvent('ss:new-research', { detail: { website } }))
}

function domainOf(input: string): string | null {
  const t = input.trim()
  if (!t) return null
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    if (!u.hostname.includes('.')) return null
    return u.hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
}

type LiveResult = { ok: true; domain?: string; state: string; summary: string; technical: string; relevance: string; intent: string; credits: string } | { ok: false; error: string }

export function NewResearchDialog({ open, onOpenChange, ctx }: { open: boolean; onOpenChange: (o: boolean) => void; ctx: ResearchContext }) {
  const [website, setWebsite] = useState('')
  const [goal, setGoal] = useState<'find' | 'prove'>('prove')
  const [seller, setSeller] = useState('')
  const [token, setToken] = useState('')
  const [confirmSpend, setConfirmSpend] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<LiveResult | null>(null)

  useEffect(() => {
    const onOpen = (e: Event) => {
      const w = (e as CustomEvent<{ website?: string }>).detail?.website
      if (w !== undefined) setWebsite(w)
      if (w) setGoal('prove')
      setResult(null)
      setConfirmSpend(false)
    }
    window.addEventListener('ss:new-research', onOpen)
    return () => window.removeEventListener('ss:new-research', onOpen)
  }, [])

  const domain = domainOf(website)
  const known = domain ? ctx.known.find((k) => k.domain === domain) : undefined
  const invalid = website.trim() !== '' && !domain
  const sellerDomain = domainOf(seller)

  async function runLive() {
    setBusy(true)
    setResult(null)
    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-switchsignal-operator': token },
        body: JSON.stringify({ website, confirmMaxCredits: ctx.budget.maxPerProspect }),
      })
      const body = await res.json()
      setResult(res.ok ? { ok: true, ...body } : { ok: false, error: body.error ?? `Request failed (${res.status})` })
    } catch {
      setResult({ ok: false, error: 'The server could not be reached. Nothing was spent by this page.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="What would you like to find?" description="Every run proves something before anyone is pitched. Nothing is sent from SwitchSignal.">
      <form
        onSubmit={(e) => {
          e.preventDefault()
        }}
        className="space-y-4"
      >
        <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Research goal">
          {([
            ['find', 'A', 'Find new customers', 'Read public complaints about your competitors and test them.', Search],
            ['prove', 'B', 'Prove value to a prospect', 'Research one company, build a sample with Olostep, verify it.', Sparkles],
          ] as const).map(([id, letter, title, text, Icon]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={goal === id}
              onClick={() => { setGoal(id); setResult(null) }}
              className={cn('rounded-xl border p-3.5 text-left transition-colors', goal === id ? 'border-forest bg-lime-soft shadow-[0_2px_0_#163f36]' : 'border-line bg-surface-warm hover:border-forest/40')}
            >
              <span className="flex items-center gap-2 font-mono text-[11.5px] uppercase tracking-[0.1em] text-muted"><Icon className="size-3.5 text-forest" /> Option {letter}</span>
              <span className="mt-1.5 block font-display text-[17px] font-bold tracking-[-0.02em] text-ink">{title}</span>
              <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{text}</span>
            </button>
          ))}
        </div>

        {goal === 'find' ? (
          <div className="space-y-3">
            <div>
              <label htmlFor="nr-seller" className="text-[13px] font-medium text-ink-2">Your website</label>
              <input id="nr-seller" value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="e.g. olostep.com" autoComplete="off" className="mt-1 h-10 w-full rounded-full border border-line-strong bg-surface px-4 text-[14.5px] outline-none placeholder:text-faint focus:border-forest focus:ring-2 focus:ring-forest/15" />
            </div>
            {sellerDomain === 'olostep.com' && (
              <Notice tone="ok" icon={ShieldCheck} title="Captured discovery exists for olostep.com">
                <p>6 competitors, 9 repositories, 161 issues listed. Open it instead of spending credits again.</p>
                <ButtonLink href="/discover" variant="secondary" size="sm" className="mt-2" onClick={() => onOpenChange(false)}>Open Discover <ArrowRight className="size-3.5" /></ButtonLink>
              </Notice>
            )}
            {sellerDomain && sellerDomain !== 'olostep.com' && (
              <Notice tone="neutral" icon={Lock} title="Not available in this workspace">
                Captured competitor data exists only for olostep.com. Discovering for {sellerDomain} needs {ctx.mode === 'live' ? 'a live run, which is not wired to this dialog yet' : 'live research, which is off'}. Nothing was run and nothing was spent.
              </Notice>
            )}
          </div>
        ) : (
        <>
        <div>
          <label htmlFor="nr-website" className="text-[13px] font-medium text-ink-2">
            Prospect website
          </label>
          <input
            id="nr-website"
            value={website}
            onChange={(e) => {
              setWebsite(e.target.value)
              setResult(null)
            }}
            placeholder="e.g. rezora.io"
            autoComplete="off"
            className="mt-1 h-10 w-full rounded-full border border-line-strong bg-surface px-4 text-[14.5px] outline-none transition-colors placeholder:text-faint focus:border-forest focus:ring-2 focus:ring-forest/15"
          />
          {invalid && <p className="mt-1.5 text-xs text-bad">Enter a public website address, for example rezora.io.</p>}
        </div>

        <dl className="grid grid-cols-2 gap-2 text-[13px]" aria-label="Cost">
          <div className="rounded-xl border border-line bg-surface-warm px-3 py-2.5">
            <dt className="text-muted">Estimate (worst case)</dt>
            <dd className="mt-0.5 font-display text-[18px] font-bold text-ink">{ctx.estimate.credits} credits</dd>
          </div>
          <div className="rounded-xl border border-line bg-surface-warm px-3 py-2.5">
            <dt className="text-muted">Actual spend</dt>
            <dd className="mt-0.5 font-display text-[18px] font-bold text-ink">{result?.ok ? result.credits : 'None yet'}</dd>
          </div>
        </dl>

        {known && (
          <Notice tone="ok" icon={ShieldCheck} title={`${known.name} already has captured results`}>
            <p>Open the existing research instead of spending credits again.</p>
            <ButtonLink href={`/prospects/${known.domain}`} variant="secondary" size="sm" className="mt-2" onClick={() => onOpenChange(false)}>
              Open {known.name} <ArrowRight className="size-3.5" />
            </ButtonLink>
          </Notice>
        )}

        {domain && !known && ctx.mode === 'captured' && (
          <Notice tone="neutral" icon={Lock} title="Live research is off in this workspace">
            <p>
              Researching {domain} needs a live Olostep run. Estimated worst case: <strong className="font-medium">{ctx.estimate.credits} credits</strong> ({ctx.estimate.basis}). Nothing was run and nothing was spent.
            </p>
            <p className="mt-1">{ctx.modeReason}</p>
            <Link href="/settings#data-mode" className="mt-1 inline-flex items-center gap-1 font-medium text-forest hover:underline" onClick={() => onOpenChange(false)}>
              How to enable live research <ArrowRight className="size-3" />
            </Link>
          </Notice>
        )}

        {domain && !known && ctx.mode === 'live' && (
          <div className="space-y-3 rounded-xl border border-line p-3">
            <p className="flex items-start gap-2 text-[13px] text-ink-2">
              <Info className="mt-0.5 size-3.5 shrink-0 text-muted" />
              The server stops at {ctx.budget.maxPerProspect} credits for this prospect, whatever happens.
            </p>
            <label className="flex items-start gap-2 text-[13px] text-ink-2">
              <input type="checkbox" checked={confirmSpend} onChange={(e) => setConfirmSpend(e.target.checked)} className="mt-0.5 accent-[#163f36]" />
              I approve spending up to {ctx.budget.maxPerProspect} Olostep credits on {domain}.
            </label>
            <details className="rounded-lg bg-subtle/60 px-3 py-2" open={token.length === 0 ? undefined : true}>
              <summary className="cursor-pointer text-[13px] font-medium text-ink-2">Advanced settings</summary>
              <div className="mt-2 space-y-2">
                <label htmlFor="nr-token" className="text-xs font-medium text-ink-2">Operator token</label>
                <input id="nr-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" className="h-8 w-full rounded-md border border-line-strong px-2.5 text-[13px] outline-none focus:border-forest" />
                <p className="text-xs text-muted">Limits: {ctx.budget.maxPerRun} credits per run, {ctx.budget.maxPerProspect} per prospect. Set on the server; not editable here.</p>
              </div>
            </details>
            <Button variant="primary" disabled={!confirmSpend || token.length < 24 || busy} onClick={runLive}>
              {busy && <Loader2 className="size-3.5 animate-spin" />}
              {busy ? 'Running live research' : 'Run live research'}
            </Button>
            {result && !result.ok && <Notice tone="bad" title="Not run">{result.error}</Notice>}
            {result && result.ok && (
              <Notice tone={result.technical === 'VERIFIED' ? 'ok' : 'warn'} title={`Live result: ${result.state.replace(/_/g, ' ').toLowerCase()}`}>
                <p>{result.summary}</p>
                <p className="mt-1">
                  Technical proof {result.technical} · Business relevance {result.relevance} · Buying intent {result.intent} · {result.credits}
                </p>
                {result.domain && (
                  <Link href={`/prospects/${result.domain}`} onClick={() => onOpenChange(false)} className="mt-2 inline-flex items-center gap-1 font-medium text-forest hover:underline">
                    Open the live result <ArrowRight className="size-3" />
                  </Link>
                )}
              </Notice>
            )}
          </div>
        )}

        {!domain && !invalid && (
          <details className="rounded-xl border border-line px-3 py-2">
            <summary className="cursor-pointer text-[13px] font-medium text-ink-2">Captured results you can open now</summary>
            <ul className="mt-2 divide-y divide-line">
              {ctx.known.map((k) => (
                <li key={k.domain}>
                  <Link href={`/prospects/${k.domain}`} onClick={() => onOpenChange(false)} className="flex items-center justify-between gap-3 px-1 py-2 text-[13px] hover:bg-subtle">
                    <span className="font-medium text-ink">{k.name}</span>
                    <span className="truncate text-xs text-muted">{k.domain} · {k.state}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
        </>
        )}
      </form>
    </Modal>
  )
}

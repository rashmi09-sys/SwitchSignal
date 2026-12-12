'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, Info, Loader2, Lock, ShieldCheck } from 'lucide-react'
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

type LiveResult = { ok: true; state: string; summary: string; technical: string; relevance: string; intent: string; credits: string } | { ok: false; error: string }

export function NewResearchDialog({ open, onOpenChange, ctx }: { open: boolean; onOpenChange: (o: boolean) => void; ctx: ResearchContext }) {
  const [website, setWebsite] = useState('')
  const [token, setToken] = useState('')
  const [confirmSpend, setConfirmSpend] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<LiveResult | null>(null)

  useEffect(() => {
    const onOpen = (e: Event) => {
      const w = (e as CustomEvent<{ website?: string }>).detail?.website
      if (w !== undefined) setWebsite(w)
      setResult(null)
      setConfirmSpend(false)
    }
    window.addEventListener('ss:new-research', onOpen)
    return () => window.removeEventListener('ss:new-research', onOpen)
  }, [])

  const domain = domainOf(website)
  const known = domain ? ctx.known.find((k) => k.domain === domain) : undefined
  const invalid = website.trim() !== '' && !domain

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
    <Modal open={open} onOpenChange={onOpenChange} title="New research" description="Research a company website: understand what it sells, pick the proof that would matter to it, and run that proof before any outreach.">
      <form
        onSubmit={(e) => {
          e.preventDefault()
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="nr-website" className="text-xs font-medium text-ink-2">
            Company website
          </label>
          <input
            id="nr-website"
            value={website}
            onChange={(e) => {
              setWebsite(e.target.value)
              setResult(null)
            }}
            placeholder="https://company.com"
            autoComplete="off"
            className="mt-1 h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-[14px] outline-none transition-colors placeholder:text-faint focus:border-accent focus:ring-2 focus:ring-accent/15"
          />
          {invalid && <p className="mt-1.5 text-xs text-bad">Enter a public website address, for example rezora.io.</p>}
        </div>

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
            <Link href="/settings#data-mode" className="mt-1 inline-flex items-center gap-1 font-medium text-accent hover:underline" onClick={() => onOpenChange(false)}>
              How to enable live research <ArrowRight className="size-3" />
            </Link>
          </Notice>
        )}

        {domain && !known && ctx.mode === 'live' && (
          <div className="space-y-3 rounded-md border border-line p-3">
            <p className="flex items-start gap-2 text-[13px] text-ink-2">
              <Info className="mt-0.5 size-3.5 shrink-0 text-muted" />
              Estimated worst case {ctx.estimate.credits} credits. The server stops at {ctx.budget.maxPerProspect} credits for this prospect, whatever happens.
            </p>
            <div>
              <label htmlFor="nr-token" className="text-xs font-medium text-ink-2">
                Operator token
              </label>
              <input id="nr-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" className="mt-1 h-8 w-full rounded-md border border-line-strong px-2.5 text-[13px] outline-none focus:border-accent" />
            </div>
            <label className="flex items-start gap-2 text-[13px] text-ink-2">
              <input type="checkbox" checked={confirmSpend} onChange={(e) => setConfirmSpend(e.target.checked)} className="mt-0.5 accent-[#4338ca]" />
              I approve spending up to {ctx.budget.maxPerProspect} Olostep credits on {domain}.
            </label>
            <Button variant="primary" disabled={!confirmSpend || token.length < 24 || busy} onClick={runLive}>
              {busy && <Loader2 className="size-3.5 animate-spin" />}
              {busy ? 'Running live research' : 'Run live research'}
            </Button>
            {result && !result.ok && <Notice tone="bad" title="Not run">{result.error}</Notice>}
            {result && result.ok && (
              <Notice tone={result.technical === 'VERIFIED' ? 'ok' : 'warn'} title={`Result: ${result.state.replace(/_/g, ' ').toLowerCase()}`}>
                <p>{result.summary}</p>
                <p className="mt-1">
                  Technical proof {result.technical} · Business relevance {result.relevance} · Buying intent {result.intent} · {result.credits}
                </p>
              </Notice>
            )}
          </div>
        )}

        {!domain && !invalid && (
          <div>
            <p className="text-xs text-muted">Captured results you can open now:</p>
            <ul className="mt-2 divide-y divide-line rounded-md border border-line">
              {ctx.known.map((k) => (
                <li key={k.domain}>
                  <Link href={`/prospects/${k.domain}`} onClick={() => onOpenChange(false)} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px] hover:bg-subtle">
                    <span className="font-medium text-ink">{k.name}</span>
                    <span className="truncate text-xs text-muted">{k.domain} · {k.state}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>
    </Modal>
  )
}

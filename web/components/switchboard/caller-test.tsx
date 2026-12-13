'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Loader2 } from 'lucide-react'
import type { AgentAnswer } from '../../../src/lib/agent/answer.ts'
import { cn } from '@/lib/utils'

/** Short chip labels for saved caller questions. Falls back to the question itself. */
function chipLabel(q: string): string {
  const rules: Array<[RegExp, string]> = [
    [/areas?.*serve|serve/i, 'Service areas'],
    [/repair/i, 'Home repairs'],
    [/military|pcs/i, 'Military relocation'],
    [/office/i, 'Office location'],
    [/weekend/i, 'Weekend availability'],
    [/commission/i, 'Commission rates'],
  ]
  return rules.find(([re]) => re.test(q))?.[1] ?? q
}

/**
 * "Can this voice agent answer a customer's question?" Saved questions answered by the engine from verified
 * sections, plus a free-form box that runs the same retrieval on the server. It quotes or declines; there is
 * no voice call and no generated text.
 */
export function CallerTest({ answers, unsupported, run, notice, allowCustom = true }: { answers: AgentAnswer[]; unsupported: AgentAnswer; run: string; notice?: string | null; allowCustom?: boolean }) {
  const saved = [...answers, unsupported]
  const [a, setA] = useState<AgentAnswer>(saved[0]!)
  const [custom, setCustom] = useState('')
  const [isCustom, setIsCustom] = useState(false)
  const [showQuote, setShowQuote] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function ask(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ run, question: custom }) })
      const body = await res.json()
      if (!res.ok) setError(body.error ?? 'Could not answer.')
      else {
        setA(body as AgentAnswer)
        setIsCustom(true)
        setShowQuote(false)
      }
    } catch {
      setError('The server could not be reached.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-7 p-6 md:grid-cols-[40%_minmax(0,1fr)] md:p-7" data-testid="caller-test">
      <div>
        <h2 className="font-display text-[22px] font-bold tracking-[-0.03em] text-ink">Can the agent answer?</h2>
        <p className="mt-1.5 text-[15.5px] text-muted">
          {answers.filter((x) => x.answered).length} answers with sources · {[unsupported, ...answers].filter((x) => !x.answered).length} declined
        </p>
        <div className="mt-4 flex flex-wrap gap-1.5" role="listbox" aria-label="Caller questions">
          {saved.map((q) => {
            const on = !isCustom && q.question === a.question
            return (
              <button
                key={q.question}
                role="option"
                aria-selected={on}
                title={q.question}
                onClick={() => {
                  setA(q)
                  setIsCustom(false)
                  setShowQuote(false)
                }}
                className={cn('rounded-full border px-3.5 py-2 text-[14px] transition-colors', on ? 'border-forest bg-forest text-white' : 'border-[#d6d8cc] bg-surface-warm text-ink-2 hover:border-forest/50')}
              >
                {chipLabel(q.question)}
              </button>
            )
          })}
        </div>
        {allowCustom && (
          <form onSubmit={ask} className="mt-5">
            <label htmlFor={`own-${run}`} className="text-[13px] font-medium text-muted">
              Ask your own question
            </label>
            <div className="mt-1.5 flex gap-2">
              <input id={`own-${run}`} value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={200} placeholder="Do you do home staging?" className="h-10 min-w-0 flex-1 rounded-full border border-[#d6d8cc] bg-surface px-4 text-[14.5px] outline-none focus:border-forest" />
              <button type="submit" disabled={custom.trim().length < 3 || busy} className="inline-flex h-10 items-center rounded-full bg-forest px-4 text-[14px] font-medium text-white disabled:opacity-40">
                {busy ? <Loader2 className="size-4 animate-spin" /> : 'Ask'}
              </button>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">Searches only the verified sections. Quotes or declines; never invents. Can pick the wrong section, so check the source.</p>
            {error && <p className="mt-1 text-[13px] text-bad">{error}</p>}
          </form>
        )}
      </div>

      <div className="min-w-0 md:border-l md:border-line md:pl-7" aria-live="polite">
        <AnimatePresence mode="wait">
          <motion.div key={a.question + String(isCustom)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Caller{isCustom ? ' · your question' : ''}</p>
            <h3 className="mt-1 font-display text-[22px] font-bold tracking-[-0.03em] text-ink">{a.question}</h3>
            <p className="mt-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">{a.answered ? 'Agent · quoted from the website' : 'Agent · declined'}</p>
            <p className={cn('mt-1 text-[16px] leading-[1.65]', a.answered ? 'text-ink-2' : 'text-ink')}>{a.answer}</p>
            {a.answered ? (
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <a href={a.citations[0]!.sourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[15px] font-semibold text-forest underline underline-offset-4">
                  View source <ArrowUpRight className="size-4" />
                </a>
                <button onClick={() => setShowQuote((s) => !s)} aria-expanded={showQuote} className="text-[14px] font-medium text-muted underline underline-offset-4 hover:text-ink">
                  {showQuote ? 'Hide exact quote' : 'Show exact quote'}
                </button>
              </div>
            ) : (
              <p className="mt-4 inline-flex rounded-full bg-[#eeeee8] px-3 py-1 text-[14px] font-semibold text-[#4f524e]" data-testid="declined">
                Declined · no verified answer
              </p>
            )}
            {showQuote && a.citations[0] && (
              <blockquote className="mt-3 rounded-[12px] border border-line bg-surface-warm px-4 py-3 text-[14.5px] leading-relaxed text-ink-2">
                <span className="mb-1 block text-[12.5px] text-muted">Section &ldquo;{a.citations[0].section}&rdquo;</span>
                <span className="whitespace-pre-line">{a.citations[0].quote}</span>
              </blockquote>
            )}
            <p className="mt-3 font-mono text-[12px] text-muted">{a.reason}</p>
          </motion.div>
        </AnimatePresence>
        {notice && <p className="mt-6 border-t border-line pt-3 text-[12.5px] leading-relaxed text-muted">{notice}</p>}
      </div>
    </div>
  )
}

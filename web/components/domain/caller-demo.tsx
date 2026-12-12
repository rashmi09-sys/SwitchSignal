'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Ban, ExternalLink, Loader2, MessageSquareQuote, Phone } from 'lucide-react'
import type { AgentAnswer } from '../../../src/lib/agent/answer.ts'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn, pathOf } from '@/lib/utils'

/**
 * Saved caller questions with the answers the engine produced from the verified sections, plus an optional
 * free-form box that runs the same retrieval on the server. It quotes or declines; it never writes new text.
 */
export function CallerDemo({ answers, unsupported, run, allowCustom = true, compact = false }: { answers: AgentAnswer[]; unsupported: AgentAnswer; run: string; allowCustom?: boolean; compact?: boolean }) {
  const saved = [...answers, unsupported]
  const [selected, setSelected] = useState<AgentAnswer>(saved[0]!)
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isCustom, setIsCustom] = useState(false)

  async function ask(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ run, question: custom }) })
      const body = await res.json()
      if (!res.ok) setError(body.error ?? 'Could not answer.')
      else {
        setSelected(body as AgentAnswer)
        setIsCustom(true)
      }
    } catch {
      setError('The server could not be reached.')
    } finally {
      setBusy(false)
    }
  }

  const a = selected
  return (
    <div className={cn('grid gap-4', !compact && 'lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]')}>
      <div>
        <p className="mb-2 text-xs font-medium text-muted">Saved caller questions</p>
        <ul className="space-y-1" role="listbox" aria-label="Caller questions">
          {saved.map((q) => {
            const active = !isCustom && q.question === a.question
            return (
              <li key={q.question}>
                <button
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setSelected(q)
                    setIsCustom(false)
                  }}
                  className={cn('flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left text-[13px] transition-colors', active ? 'border-ink bg-surface text-ink shadow-[0_0_0_1px_var(--color-ink)]' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}
                >
                  <span className={cn('mt-1 size-1.5 shrink-0 rounded-full', q.answered ? 'bg-ok' : 'bg-faint')} aria-hidden="true" />
                  <span className="min-w-0 flex-1">{q.question}</span>
                  {!q.answered && <Badge tone="outline">Unsupported</Badge>}
                </button>
              </li>
            )
          })}
        </ul>
        {allowCustom && (
          <form onSubmit={ask} className="mt-4">
            <label htmlFor={`ask-${run}`} className="text-xs font-medium text-muted">Try your own question</label>
            <div className="mt-1 flex gap-1.5">
              <input id={`ask-${run}`} value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={200} placeholder="e.g. Do you do home staging?" className="h-8 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-2.5 text-[13px] outline-none focus:border-accent" />
              <Button type="submit" disabled={custom.trim().length < 3 || busy}>
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : 'Ask'}
              </Button>
            </div>
            <p className="mt-1.5 text-2xs leading-relaxed text-faint">Searches only the verified sections. It quotes the source or declines; nothing is generated. It can pick the wrong section, so check the source link.</p>
            {error && <p className="mt-1 text-xs text-bad">{error}</p>}
          </form>
        )}
      </div>

      <div className="min-w-0 rounded-lg border border-line bg-subtle/50 p-4" aria-live="polite">
        <AnimatePresence mode="wait">
          <motion.div key={a.question + String(isCustom)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="space-y-3">
            <div className="flex items-start gap-2.5">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-muted ring-1 ring-line"><Phone className="size-3" /></span>
              <div>
                <p className="text-2xs font-medium uppercase tracking-[0.05em] text-faint">Caller{isCustom ? ' (your question)' : ''}</p>
                <p className="text-[14px] text-ink">{a.question}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', a.answered ? 'bg-ink text-white' : 'bg-surface text-muted ring-1 ring-line')}>
                {a.answered ? <MessageSquareQuote className="size-3" /> : <Ban className="size-3" />}
              </span>
              <div className="min-w-0">
                <p className="text-2xs font-medium uppercase tracking-[0.05em] text-faint">Agent {a.answered ? '(quoted from the website)' : '(declined)'}</p>
                <p className={cn('text-[14px] leading-relaxed', a.answered ? 'text-ink' : 'text-ink-2')}>{a.answer}</p>
              </div>
            </div>
            {a.citations.map((c) => (
              <div key={c.sourceUrl + c.section} className="ml-8 rounded-md border border-line bg-surface px-3 py-2.5">
                <p className="text-xs text-muted">Supporting excerpt · section &ldquo;{c.section}&rdquo;</p>
                <blockquote className="mt-1 border-l-2 border-accent-line pl-2.5 text-[13px] leading-relaxed text-ink-2">{c.quote}</blockquote>
                <a href={c.sourceUrl} target="_blank" rel="noreferrer noopener" className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                  {pathOf(c.sourceUrl)} <ExternalLink className="size-3" />
                </a>
              </div>
            ))}
            <p className="ml-8 text-xs text-muted">{a.reason}.</p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

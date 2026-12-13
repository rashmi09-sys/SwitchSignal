'use client'

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { ArrowUpDown, ChevronLeft, ChevronRight, CircleCheck, CircleMinus, CircleX, Clock3, Download, FileText, Filter, History, Layers, Loader2, Lock, Mail, Rows3, PieChart, ShieldX, Upload, Activity as Pulse, Search } from 'lucide-react'
import type { AgentAnswer } from '../../../src/lib/agent/answer.ts'
import type { Board, BoardCompany, Outcome } from '@/lib/board'
import { cn } from '@/lib/utils'
import { CompanyMark, Illustration, TopicIcon, topicOf } from './icons'
import { SignalHero } from './signal-hero'

/** Short status labels and icons. Each outcome keeps its own look. */
export const STATUS: Record<Outcome | 'processing', { label: string; icon: typeof CircleCheck; cls: string }> = {
  ready: { label: 'Verified', icon: CircleCheck, cls: 'bg-[#ddf4ff] text-[#075798]' },
  partial: { label: 'Partial', icon: PieChart, cls: 'bg-[#fff6e0] text-[#8a5a0a]' },
  waiting: { label: 'Needs input', icon: Clock3, cls: 'bg-[#eaf1f9] text-[#375775]' },
  weak: { label: 'Rejected', icon: ShieldX, cls: 'bg-[#eff2f7] text-[#596981]' },
  skipped: { label: 'Skipped', icon: CircleMinus, cls: 'bg-[#eff2f7] text-[#596981]' },
  failed: { label: 'Failed', icon: CircleX, cls: 'bg-[#f9e7e3] text-[#8c2f22]' },
  processing: { label: 'Processing', icon: Loader2, cls: 'bg-[#eaf1f9] text-[#375775]' },
}

export function StatusChip({ outcome, className }: { outcome: Outcome; className?: string }) {
  const s = STATUS[outcome]
  const Icon = s.icon
  return (
    <span className={cn('inline-flex w-fit items-center gap-[5px] whitespace-nowrap rounded-[8px] px-[9px] py-[6px] text-[12px] font-bold max-[600px]:px-1 max-[600px]:text-[11px]', s.cls, className)}>
      <Icon className="size-[15px]" strokeWidth={1.7} aria-hidden="true" />
      {s.label}
    </span>
  )
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
const PAGE = 8
type SortKey = 'company' | 'proof' | 'sections'
const ORDER: Outcome[] = ['ready', 'waiting', 'partial', 'weak', 'skipped', 'failed']

function csvCell(v: string) {
  const safe = /^[=+@\-\t\r]/.test(v) ? `'${v}` : v
  return `"${safe.replace(/"/g, '""')}"`
}

export function ReviewWorkspace({ latest, benchmark, seller, view, toolbar, footer }: { latest: Board; benchmark: Board; seller: string; view: React.ReactNode; toolbar?: React.ReactNode; footer?: React.ReactNode }) {
  const [history, setHistory] = useState(false)
  const board = history ? benchmark : latest
  const ready = latest.companies.filter((c) => c.outcome === 'ready')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'all' | Outcome>('all')
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'proof', dir: 1 })
  const [page, setPage] = useState(0)
  const [selKey, setSelKey] = useState<string | null>(ready[0]?.key ?? latest.companies[0]?.key ?? null)
  const inspector = useRef<HTMLElement>(null)

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = board.companies.filter((c) => (status === 'all' || c.outcome === status) && (!needle || `${c.name} ${c.domain}`.toLowerCase().includes(needle)))
    const val = (c: BoardCompany) => (sort.k === 'company' ? c.name.toLowerCase() : sort.k === 'sections' ? -c.rows : ORDER.indexOf(c.outcome))
    return [...list].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir)
  }, [board, q, status, sort])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const visible = rows.slice(page * PAGE, page * PAGE + PAGE)
  const selected = board.companies.find((c) => c.key === selKey) ?? board.companies.find((c) => c.domain === latest.companies.find((x) => x.key === selKey)?.domain) ?? rows[0]
  const indexOf = (c: BoardCompany) => latest.companies.findIndex((x) => x.domain === c.domain)

  function choose(c: BoardCompany, reveal = false) {
    setSelKey(c.key)
    if (reveal && window.innerWidth <= 940) requestAnimationFrame(() => inspector.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  function toggleSort(k: SortKey) {
    setSort((s) => (s.k === k ? { k, dir: (s.dir * -1) as 1 | -1 } : { k, dir: 1 }))
  }
  function exportCsv() {
    const head = ['company', 'domain', 'proof', 'sections', 'status', 'run']
    const lines = rows.map((c) => [c.name, c.domain, STATUS[c.outcome].label, String(c.rows), c.stateLabel, c.runLabel].map(csvCell).join(','))
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'switchsignal-review-queue.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const title = ready.length ? `${WORDS[ready.length] ?? ready.length} proof${ready.length === 1 ? ' is' : 's are'} ready.` : 'No proof is ready yet.'
  const headCls = 'inline-flex items-center gap-1 text-left hover:text-ink'

  return (
    <div className="space-y-[22px]">
      <SignalHero kicker={<>{seller} &nbsp; / &nbsp; {latest.companies.length} reviewed</>} title={<span data-testid="board-headline">{title}</span>} aside={toolbar}>
        {ready[0] ? (
          <button onClick={() => { setHistory(false); setQ(''); setStatus('all'); choose(ready[0]!, true) }} className="inline-flex items-center gap-[15px] rounded-[9px] bg-ice px-[18px] py-3 text-[14px] font-bold text-[#071936] transition-colors hover:bg-white max-[600px]:px-2.5 max-[600px]:text-[12px]">
            Review {ready[0].name.split(' ')[0]} <span aria-hidden="true">↗</span>
          </button>
        ) : (
          <button onClick={() => window.dispatchEvent(new CustomEvent('ss:new-research', { detail: {} }))} className="inline-flex items-center gap-2 rounded-[9px] bg-ice px-[18px] py-3 text-[14px] font-bold text-[#071936] hover:bg-white">
            New research
          </button>
        )}
      </SignalHero>

      {view ?? (
        <div className="grid items-stretch gap-[22px] max-[940px]:grid-cols-1 min-[941px]:grid-cols-[1.33fr_1fr] max-[600px]:gap-3">
          <section className="min-w-0 overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_8px_28px_#0a3a7110]" aria-label="Review queue">
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-[23px] py-[19px] max-[600px]:p-[15px]">
              <h2 className="font-display text-[20px] font-bold tracking-[-0.04em]">Review queue</h2>
              <div className="flex items-center gap-1.5">
                <label className="relative">
                  <span className="sr-only">Find company</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-faint" aria-hidden="true" />
                  <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} placeholder="Find company…" className="h-[34px] w-[150px] rounded-full border border-line bg-[#fcfdff] pl-8 pr-3 text-[13px] outline-none focus:border-electric max-[600px]:w-[120px]" />
                </label>
                <label className="relative grid size-[34px] place-items-center rounded-full border border-line text-ink-2 hover:bg-[#f1f7fc]" title="Filter by status">
                  <Filter className="size-4" aria-hidden="true" />
                  <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value as 'all' | Outcome); setPage(0) }} className="absolute inset-0 cursor-pointer opacity-0">
                    <option value="all">All</option>
                    {ORDER.map((o) => <option key={o} value={o}>{STATUS[o].label}</option>)}
                  </select>
                </label>
                <button onClick={() => { setHistory((h) => !h); setPage(0) }} aria-pressed={history} aria-label={history ? 'Show latest result per company' : 'Show original benchmark'} title={history ? 'Showing the original benchmark' : 'Compare with the original benchmark'} className={cn('grid size-[34px] place-items-center rounded-full border border-line text-ink-2 hover:bg-[#f1f7fc]', history && 'border-electric bg-[#eff8ff] text-[#0c528d]')}>
                  <History className="size-4" />
                </button>
                <button onClick={exportCsv} aria-label="Export CSV" title="Export CSV" className="grid size-[34px] place-items-center rounded-full border border-line text-ink-2 hover:bg-[#f1f7fc] max-[600px]:hidden">
                  <Download className="size-4" />
                </button>
                <Link href="/prospects?view=list" aria-label="All columns" title="All columns" className="grid size-[34px] place-items-center rounded-full border border-line text-ink-2 hover:bg-[#f1f7fc] max-[600px]:hidden">
                  <Rows3 className="size-4" />
                </Link>
                <Link href="/prospects?view=list&import=1" aria-label="Import CSV" title="Import CSV or a list of websites" className="grid size-[34px] place-items-center rounded-full border border-line text-ink-2 hover:bg-[#f1f7fc] max-[600px]:hidden">
                  <Upload className="size-4" />
                </Link>
              </div>
            </div>
            {history && <p className="border-t border-line bg-[#f7faff] px-[23px] py-2 text-[12.5px] text-muted">Original benchmark · 12 Dec, before the customer-site run</p>}
            <div role="table" aria-label="Prospects" className="text-[14px]">
              <div role="row" className="grid grid-cols-[1.35fr_1fr_65px_20px] items-center gap-[9px] border-t border-line bg-[#f7faff] px-[22px] py-[11px] text-[12px] text-[#516683] max-[600px]:grid-cols-[1.46fr_.95fr_46px] max-[600px]:px-2.5 max-[600px]:text-[11px]">
                <span role="columnheader"><button className={headCls} onClick={() => toggleSort('company')}>Company{sort.k === 'company' && <ArrowUpDown className="size-3" aria-hidden="true" />}</button></span>
                <span role="columnheader"><button className={headCls} onClick={() => toggleSort('proof')}>Proof{sort.k === 'proof' && <ArrowUpDown className="size-3" aria-hidden="true" />}</button></span>
                <span role="columnheader"><button className={headCls} onClick={() => toggleSort('sections')}>Sections{sort.k === 'sections' && <ArrowUpDown className="size-3" aria-hidden="true" />}</button></span>
                <span aria-hidden="true" className="max-[600px]:hidden" />
              </div>
              {visible.map((c) => {
                const sel = selected?.key === c.key
                return (
                  <button
                    key={c.key}
                    role="row"
                    aria-selected={sel}
                    data-testid={`queue-${c.domain}`}
                    onClick={() => choose(c, true)}
                    className={cn('grid w-full grid-cols-[1.35fr_1fr_65px_20px] items-center gap-[9px] border-t border-line px-[22px] py-[15px] text-left transition-colors max-[600px]:grid-cols-[1.46fr_.95fr_46px] max-[600px]:gap-[3px] max-[600px]:px-2.5 max-[600px]:py-3', sel ? 'bg-[#eff8ff] shadow-[inset_3px_0_#189bff]' : 'hover:bg-[#f7faff]')}
                  >
                    <span role="cell" className="flex min-w-0 items-center gap-[13px] max-[600px]:gap-2">
                      <span className="max-[600px]:hidden"><CompanyMark index={indexOf(c)} color={c.color} name={c.name} /></span>
                      <span className="hidden max-[600px]:inline"><CompanyMark index={indexOf(c)} color={c.color} name={c.name} size={31} /></span>
                      <span className="min-w-0">
                        <b className="block truncate text-[16px] font-bold max-[600px]:text-[14px]">{c.name}</b>
                        <small className="mt-[3px] block truncate text-[12px] text-[#63748e] max-[600px]:text-[11px]">{c.domain}{c.runId.startsWith('live:') && <span className="ml-1.5 rounded bg-[#ddf4ff] px-1 font-mono text-[10px] text-[#075798]">LIVE</span>}</small>
                      </span>
                    </span>
                    <span role="cell"><StatusChip outcome={c.outcome} /></span>
                    <span role="cell" className="tabular">{c.rows > 0 ? c.rows : '—'}</span>
                    <ChevronRight className={cn('size-[18px] max-[600px]:hidden', sel ? 'text-[#0863ba]' : 'text-[#7693b4]')} aria-hidden="true" />
                  </button>
                )
              })}
              {rows.length === 0 && (
                <div className="flex flex-col items-center gap-2 border-t border-line px-6 py-10 text-center">
                  <Illustration kind="empty" />
                  <p className="text-[14px] font-semibold">No matches</p>
                  <button className="text-[13px] font-bold text-[#095999]" onClick={() => { setQ(''); setStatus('all') }}>Clear filters</button>
                </div>
              )}
            </div>
            {pages > 1 && (
              <div className="flex items-center justify-end gap-2 border-t border-line px-[22px] py-2 text-[12.5px] text-muted">
                <button aria-label="Previous page" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="grid size-7 place-items-center rounded-full hover:bg-[#f1f7fc] disabled:opacity-40"><ChevronLeft className="size-4" /></button>
                {page + 1} / {pages}
                <button aria-label="Next page" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} className="grid size-7 place-items-center rounded-full hover:bg-[#f1f7fc] disabled:opacity-40"><ChevronRight className="size-4" /></button>
              </div>
            )}
          </section>

          <section ref={inspector} className="min-w-0 scroll-mt-24 rounded-[20px] border border-line bg-white p-6 shadow-[0_8px_28px_#0a3a7110] max-[1130px]:p-[18px] max-[600px]:p-[15px]" aria-label="Prospect inspector" data-testid="inspector">
            {selected ? <Inspector key={selected.key} c={selected} index={indexOf(selected)} /> : <p className="text-[14px] text-muted">No matching prospect</p>}
          </section>
        </div>
      )}
      {footer}
    </div>
  )
}

function Inspector({ c, index }: { c: BoardCompany; index: number }) {
  const intent = c.assessments.intent.level === 'none' ? 'No buying signal' : `Buying signal: ${c.assessments.intent.level}`
  const links = [
    c.proofToken ? { label: 'Full proof', href: `/preview/${c.proofToken}`, icon: FileText } : { label: 'Proof Lab', href: '/proof-lab', icon: FileText },
    { label: 'History', href: `/prospects/${c.domain}?tab=history${c.runId === 'benchmark' ? '&run=benchmark' : ''}`, icon: History },
    { label: 'Drafts', href: `/outreach?prospect=${c.domain}`, icon: Mail },
    { label: 'Assessment', href: `/prospects/${c.domain}${c.runId === 'benchmark' ? '?run=benchmark' : ''}`, icon: Layers },
  ]
  return (
    <div className="animate-fade-in">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-[13px]">
          <CompanyMark index={index} color={c.color} name={c.name} size={45} />
          <div className="min-w-0">
            <h2 className="truncate font-display text-[21px] font-bold tracking-[-0.03em] max-[600px]:text-[18px]" data-testid="inspector-name">{c.name}</h2>
            <p className="mt-[3px] text-[12px] text-[#63748e]">{c.domain} · {c.runLabel}</p>
          </div>
        </div>
        {c.outcome === 'ready' ? (
          <span className="inline-flex shrink-0 items-center gap-[5px] rounded-[8px] bg-[#ddf4ff] px-[9px] py-[6px] text-[12px] font-bold text-[#075798]"><CircleCheck className="size-[15px]" strokeWidth={1.7} />Ready to review</span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-[5px] rounded-[8px] bg-[#eff2f7] px-[9px] py-[6px] text-[12px] font-bold text-[#596981]"><Lock className="size-[14px]" strokeWidth={1.7} />Outreach blocked</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line py-[21px] text-[13px] text-[#405572] max-[600px]:gap-x-3">
        <span className="inline-flex items-center gap-1.5"><Layers className="size-[18px] text-[#326899]" strokeWidth={1.7} aria-hidden="true" />{c.rows} section{c.rows === 1 ? '' : 's'}</span>
        <span className="inline-flex items-center gap-1.5"><FileText className="size-[18px] text-[#326899]" strokeWidth={1.7} aria-hidden="true" />{c.pages} page{c.pages === 1 ? '' : 's'}</span>
        <span className="inline-flex items-center gap-1.5" title={c.assessments.intent.text}><Pulse className="size-[18px] text-[#326899]" strokeWidth={1.7} aria-hidden="true" />{intent}</span>
      </div>

      {c.demo ? (
        <CallerPanel answers={c.demo.answers} unsupported={c.demo.unsupported} run={c.runId} />
      ) : (
        <Stopped c={c} />
      )}

      {c.illustrativeNotice && <p className="mt-[13px] text-[12px] leading-[1.55] text-[#717178]" title={c.illustrativeNotice}>Illustrative only · No affiliation with The Goodhart Group implied.</p>}

      <nav aria-label={`More about ${c.name}`} className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
        {links.map((l) => {
          const Icon = l.icon
          return (
            <Link key={l.label} href={l.href} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12.5px] font-bold text-[#115795] hover:bg-[#eff8ff]">
              <Icon className="size-3.5" strokeWidth={1.8} aria-hidden="true" />{l.label}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

function Stopped({ c }: { c: BoardCompany }) {
  const art = c.outcome === 'partial' ? 'insufficient' : c.outcome === 'failed' ? 'rejected' : c.outcome === 'waiting' ? 'researching' : 'rejected'
  const short = c.outcome === 'partial' ? `${c.rows} of 3 required sections verified` : c.outcome === 'skipped' ? 'No supported use case' : c.outcome === 'waiting' ? 'Needs a customer website' : c.outcome === 'weak' ? 'Works, but not relevant enough' : 'Run failed'
  return (
    <div className="pt-5" data-testid="inspector-stopped">
      <div className="flex items-center gap-4 rounded-[14px] border border-[#dfedfa] bg-[#f0f8ff] p-4">
        <Illustration kind={art} className="shrink-0" />
        <div className="min-w-0">
          <StatusChip outcome={c.outcome} />
          <p className="mt-2 font-display text-[17px] font-bold tracking-[-0.02em]">{short}</p>
          <p className="mt-0.5 text-[13px] text-muted">No outreach draft.</p>
        </div>
      </div>
      <details className="group mt-3 rounded-[14px] border border-line px-4 py-3">
        <summary className="cursor-pointer text-[13px] font-bold text-[#095999]">Why? · What would help</summary>
        <div className="mt-2 space-y-2 text-[13.5px] leading-relaxed text-ink-2">
          <p>{c.explanation.happened}</p>
          <p className="text-muted">{c.explanation.why}</p>
          <p><span className="font-semibold text-ink">Needs: </span>{c.explanation.needed}</p>
        </div>
      </details>
    </div>
  )
}

export function CallerPanel({ answers, unsupported, run, allowCustom = true }: { answers: AgentAnswer[]; unsupported: AgentAnswer; run: string; allowCustom?: boolean }) {
  const saved = [...answers, unsupported]
  const [i, setI] = useState(0)
  const [custom, setCustom] = useState<AgentAnswer | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const a = custom ?? saved[i]!
  const answered = answers.filter((x) => x.answered).length
  const declined = saved.length - answered

  async function ask(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      const res = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ run, question: text }) })
      const body = await res.json()
      if (!res.ok) setErr(body.error ?? 'Could not answer.')
      else setCustom(body as AgentAnswer)
    } catch {
      setErr('The server could not be reached.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-testid="caller-test">
      <p className="mt-5 text-[10px] font-bold uppercase tracking-[1.6px] text-[#526986]">Test answers &nbsp; / &nbsp; {answered} answered · {declined} declined</p>
      <div className="mb-4 mt-3 flex gap-1.5 max-[600px]:gap-1" role="listbox" aria-label="Caller questions">
        {saved.map((q, j) => {
          const t = topicOf(q.question)
          const on = !custom && j === i
          return (
            <button
              key={q.question}
              role="option"
              aria-selected={on}
              aria-label={t.label}
              title={q.question}
              onClick={() => { setCustom(null); setI(j) }}
              className={cn('flex min-w-0 flex-1 flex-col items-center gap-[7px] rounded-[10px] pb-[9px] pt-2.5 text-[11px] font-bold transition-colors max-[600px]:text-[10px]', on ? 'bg-[#081e40] text-white shadow-[0_4px_9px_#10398120]' : 'bg-[#f1f7fc] text-[#30496c] hover:bg-[#e6f1fb]')}
            >
              <TopicIcon topic={t.key} className={on ? 'text-[#8ce1ff]' : ''} />
              {t.label}
            </button>
          )
        })}
      </div>
      <div key={a.question} className="rounded-[14px] border border-[#dfedfa] bg-[#f0f8ff] px-[18px] py-4 text-[14px] leading-[1.55] animate-fade-in" aria-live="polite" data-testid="caller-answer">
        <h3 className="font-display text-[17px] font-bold tracking-[-0.01em]">{a.question}</h3>
        {a.answered ? (
          <>
            <p className="mb-[11px] mt-[5px] line-clamp-4 text-[16px]">{a.answer}</p>
            <details className="group">
              <summary className="cursor-pointer text-[13px] font-bold text-[#095999]">View evidence</summary>
              <div className="mt-2 space-y-2 animate-fade-in">
                {a.citations.map((ct) => (
                  <div key={ct.sourceUrl + ct.section} className="border-l-2 border-[#4faaf5] pl-3 text-[13px]">
                    <p className="font-semibold">{ct.section}</p>
                    <p className="whitespace-pre-line text-ink-2">&ldquo;{ct.quote}&rdquo;</p>
                    <a href={ct.sourceUrl} target="_blank" rel="noreferrer noopener" className="mt-1 inline-block font-bold text-[#115795]">Original page ↗</a>
                  </div>
                ))}
                <p className="font-mono text-[11px] text-muted">{a.reason}</p>
              </div>
            </details>
          </>
        ) : (
          <>
            <p className="mb-2 mt-[5px] text-[16px]">{a.answer}</p>
            <p className="inline-flex items-center gap-1.5 font-bold text-[#0a1c38]" data-testid="declined"><ShieldX className="size-4" strokeWidth={1.8} aria-hidden="true" />Declined · no verified answer</p>
            <details className="mt-1">
              <summary className="cursor-pointer text-[13px] font-bold text-[#095999]">Why?</summary>
              <p className="mt-1 font-mono text-[11.5px] text-muted">{a.reason}</p>
            </details>
          </>
        )}
      </div>
      {allowCustom && <form onSubmit={ask} className="mt-3 flex gap-2">
        <label htmlFor={`own-${run}`} className="sr-only">Ask your own question</label>
        <input id={`own-${run}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Ask your own question…" className="h-9 min-w-0 flex-1 rounded-full border border-line bg-[#fcfdff] px-4 text-[13.5px] outline-none focus:border-electric" />
        <button type="submit" disabled={text.trim().length < 3 || busy} className="inline-flex h-9 items-center rounded-full bg-navy px-4 text-[13px] font-bold text-white disabled:opacity-40">
          {busy ? <Loader2 className="size-4 animate-spin" /> : 'Ask'}
        </button>
      </form>}
      {err && <p className="mt-1 text-[12.5px] text-bad">{err}</p>}
    </div>
  )
}

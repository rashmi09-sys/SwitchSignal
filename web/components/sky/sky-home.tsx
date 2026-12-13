'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Loader2, X, Search as SearchIcon, ScanSearch, Hammer, ShieldCheck, PenLine, UserCheck } from 'lucide-react'
import type { AgentAnswer } from '../../../src/lib/agent/answer.ts'
import { Logo } from '@/components/shell/logo'
import { NewResearchDialog, openNewResearch, domainsIn, type ResearchContext } from '@/components/shell/new-research'
import { cn } from '@/lib/utils'
import { track } from '@/lib/analytics'
import { OlostepLink } from '@/components/analytics/olostep-link'

type Panel = 'search' | 'signals' | 'prospects' | 'proof' | 'email' | 'history'
interface DirRow { name: string; domain: string | null; website: string | null; oneLiner: string | null; status: string | null; ycUrl: string | null; researched: { state: string; verified: boolean; intent: string } | null }
interface LiveHit { domain: string; website: string; title: string | null; description: string | null; sources: string[] }

export interface SkyData {
  mode: 'captured' | 'live'
  modeReason: string
  searchCredits: number
  researchCredits: number
  budget: { maxPerRun: number; maxPerProspect: number }
  directory: { source: string; capturedAt: string; rows: DirRow[] }
  signals: {
    listed: number
    pain: number
    qualified: number
    stages: Record<string, number>
    items: Array<{ title: string; url: string; action: string; stage: string; stageLabel: string; summary: string; categories: string[]; layer: string; reason: string; next: string | null; tested: string }>
  }
  prospects: Array<{ name: string; domain: string; outcome: string; label: string; rows: number; live: boolean; demo: boolean }>
  proof: { company: string; run: string; token: string | null; answers: AgentAnswer[]; notice: string } | null
  email: {
    company: string
    domain: string
    subject: string | null
    body: string
    subjects: Array<{ angle: string; text: string }>
    variations: Array<{ label: string; channel: string; subject: string | null; body: string; passed: boolean; checks: string[] }>
  } | null
  history: Array<{ id: string; label: string; date: string; live: boolean; summary: string }>
  research: ResearchContext
}

const SHORTCUTS: Array<{ id: Panel; label: string; path: string }> = [
  { id: 'signals', label: 'Signals', path: 'M2 12h4l3-9 5 18 4-12 2 3h2' },
  { id: 'prospects', label: 'Prospects', path: 'M3 21V3h12v18M15 9h6v12M7 8h4m-4 4h4m-4 4h4' },
  { id: 'proof', label: 'Proof', path: 'M4 3h16v18H4zM8 12l3 3 5-6' },
  { id: 'email', label: 'Email', path: 'M2 5h20v14H2zM2 6l10 8 10-8' },
  { id: 'history', label: 'History', path: 'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l4 2' },
]
const PAGE = 10
const STOP = new Set(['www', 'https', 'http', 'find', 'companies', 'company', 'me', 'for', 'that', 'the', 'a', 'an', 'and', 'with', 'who', 'of', 'in', 'to', 'show', 'all'])

function Icon({ path, className }: { path: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={cn('size-[18px]', className)} aria-hidden="true">
      <path d={path} />
    </svg>
  )
}

/** Soft cloud banks drawn with SVG turbulence; decorative only. */
function Sky() {
  return (
    <svg className="pointer-events-none fixed inset-0 -z-10 h-[78vh] w-full max-[600px]:h-[45vh]" viewBox="0 0 1500 780" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <filter id="cloud" x="-50%" y="-50%" width="200%" height="200%">
          <feTurbulence type="fractalNoise" baseFrequency=".009 .02" numOctaves={5} seed={17} result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale={97} xChannelSelector="R" yChannelSelector="B" />
          <feGaussianBlur stdDeviation={5} />
        </filter>
        <linearGradient id="mist" x2="0" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <g id="bank" fill="url(#mist)" filter="url(#cloud)">
          <ellipse cx="0" cy="390" rx="310" ry="188" />
          <ellipse cx="162" cy="475" rx="260" ry="145" />
          <ellipse cx="310" cy="510" rx="202" ry="98" />
          <ellipse cx="495" cy="540" rx="210" ry="55" />
          <ellipse cx="40" cy="495" rx="175" ry="138" />
        </g>
      </defs>
      <use href="#bank" opacity=".85" transform="translate(-50 -95)" />
      <use href="#bank" transform="translate(1530 12) scale(-1 1)" />
      <use href="#bank" transform="translate(1380 -36) scale(-.5 .48)" opacity=".54" />
      <use href="#bank" transform="translate(75 180) scale(.8 .8)" />
    </svg>
  )
}

function Card({ title, onClose, children, caption }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; caption?: React.ReactNode }) {
  return (
    <>
      <div className="animate-fade-in rounded-[22px] border border-[#e3ecf5] bg-white/80 px-[22px] py-[18px] shadow-[0_6px_30px_#00206006] max-[600px]:p-3.5" data-testid="sky-card">
        <div className="flex items-center justify-between gap-3 pb-1">
          <b className="text-[16px]">{title}</b>
          <button onClick={onClose} className="flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-[13px] font-bold text-[#253e5c] hover:text-[#1264b5]">
            Close <X className="size-3.5" />
          </button>
        </div>
        {children}
      </div>
      {caption && <p className="mt-[11px] text-center text-[13px] text-[#4b6685]">{caption}</p>}
    </>
  )
}

const hit = 'flex w-full items-center gap-[15px] border-b border-[#e7eef7] py-[15px] text-left last:border-0 max-[600px]:gap-[9px]'
const more = 'text-[14px] text-[#175888] hover:text-[#1264b5] max-[600px]:text-[12px]'

export function SkyHome({ data }: { data: SkyData }) {
  const router = useRouter()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [term, setTerm] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [researchOpen, setResearchOpen] = useState(false)
  const [qa, setQa] = useState(0)
  const [live, setLive] = useState<{ state: 'confirm' | 'running' | 'done' | 'error'; hits?: LiveHit[]; note?: string } | null>(null)
  const [token, setToken] = useState('')
  const [agree, setAgree] = useState(false)
  const out = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const open = () => setResearchOpen(true)
    window.addEventListener('ss:new-research', open)
    return () => window.removeEventListener('ss:new-research', open)
  }, [])

  function show(p: Panel) {
    setPanel(p)
    track(p === 'email' ? 'Outreach generated' : 'Demo started', p === 'email' ? { data: 'saved', where: 'home' } : { panel: String(p) })
    requestAnimationFrame(() => out.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }
  function openStage(label: string) {
    track('Demo started', { panel: label.toLowerCase() })
    if (label === 'Discover') search('')
    else if (label === 'Research') show('prospects')
    else if (label === 'Build') router.push('/proof-lab')
    else if (label === 'Verify') show('proof')
    else if (label === 'Write') show('email')
    else router.push('/outreach')
  }

  function search(v: string) {
    setTerm(v)
    setQuery(v)
    setPage(0)
    setSelected([])
    setLive(data.mode === 'live' && v.trim() && domainsIn(v).length === 0 ? { state: 'confirm' } : null)
    show('search')
  }
  async function runLive() {
    setLive({ state: 'running' })
    try {
      const res = await fetch('/api/discover', { method: 'POST', headers: { 'content-type': 'application/json', 'x-switchsignal-operator': token }, body: JSON.stringify({ query, limit: 20, confirmMaxCredits: data.searchCredits }) })
      const body = await res.json()
      setLive(res.ok ? { state: 'done', hits: body.candidates, note: body.credits } : { state: 'error', note: body.error ?? `Request failed (${res.status})` })
    } catch {
      setLive({ state: 'error', note: 'The server could not be reached. Nothing was charged by this page.' })
    }
    setPage(0)
  }

  // Saved search: the whole captured directory, by name, website and description. Never a web search.
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w))
  const typed = domainsIn(query).filter((d) => /\./.test(d) && query.split(/[\s,;]+/).filter(Boolean).every((p) => domainsIn(p).length))
  const matches = data.directory.rows.filter((c) => words.every((w) => `${c.name} ${c.website ?? ''} ${c.oneLiner ?? ''}`.toLowerCase().includes(w)))
  const liveHits = live?.state === 'done' ? live.hits ?? [] : []
  const showingLive = live?.state === 'done'
  const total = showingLive ? liveHits.length : matches.length
  const pages = Math.max(1, Math.ceil(total / PAGE))
  const known = new Set(data.prospects.map((p) => p.domain))
  const toggle = (d: string) => setSelected((s) => (s.includes(d) ? s.filter((x) => x !== d) : [...s, d]))

  return (
    <div className="min-h-dvh bg-[linear-gradient(#bcdeff_0,#e2f2ff_34vh,#fff_75vh)] bg-fixed text-[#091b36]">
      <Sky />
      <header className="flex h-[78px] items-center justify-between px-[5%] max-[650px]:h-[63px]">
        <button onClick={() => { setPanel(null); setTerm(''); setQuery('') }} className="rounded-md" aria-label="SwitchSignal home">
          <Logo />
        </button>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-2 text-[13px] text-[#536783] max-[650px]:text-[11px]" title={data.modeReason}>
            <span className={cn('size-[7px] rounded-full', data.mode === 'live' ? 'bg-[#189bff]' : 'bg-[#3ab0ff]')} />
            {data.mode === 'live' ? 'Live research' : 'Saved demo'}
          </span>
          <Link href="/prospects" className="hidden rounded-full bg-white/70 px-3 py-1.5 text-[13px] font-bold text-[#253e5c] hover:text-[#1264b5] sm:inline-block">Workspace</Link>
        </div>
      </header>

      <main className="mx-auto mt-[11vh] w-[88%] max-w-[818px] pb-16 max-[600px]:mt-[9vh] max-[600px]:w-[91%]">
        <h1 className="mx-auto mb-[35px] max-w-[310px] text-center font-display text-[38px] font-bold leading-[1.06] tracking-[-0.065em] sm:max-w-none sm:text-[clamp(35px,4.5vw,62px)]">Prove it before you pitch it.</h1>
        <p className="mx-auto -mt-5 mb-7 max-w-[560px] text-center text-[17px] leading-[1.5] text-[#455c78] max-[600px]:text-[15px]">Find potential customers. Build something useful for them. Turn proof into your first conversation.</p>

        <form
          onSubmit={(e) => { e.preventDefault(); search(term) }}
          className="flex items-center gap-3 rounded-[24px] border border-white bg-white py-3 pl-5 pr-[13px] shadow-[0_14px_42px_#17438016,0_1px_4px_#16357e12] focus-within:outline focus-within:outline-2 focus-within:outline-[#4c95cd] max-[600px]:gap-1.5 max-[600px]:rounded-[20px] max-[600px]:py-[9px] max-[600px]:pl-3.5 max-[600px]:pr-[9px]"
          role="search"
        >
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            aria-label="Search companies by name, website or service"
            placeholder="Search companies, industries or domains..."
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[17px] text-[#142f4f] outline-none placeholder:text-[#7b8ea8] max-[600px]:text-[16px]"
          />
          <button className="rounded-[17px] bg-[#071d3b] px-[21px] py-[13px] text-[15px] font-bold text-white hover:text-[#b8e9ff] max-[600px]:px-3 max-[600px]:text-[14px]">Discover</button>
        </form>

        <div className="my-3.5 flex flex-wrap items-center justify-center gap-2 text-[13px] max-[600px]:text-[12px]">
          <button type="button" onClick={() => search('')} className="cursor-pointer rounded-full border border-[#cfe0f1] bg-white/70 px-3.5 py-1.5 font-semibold text-[#355678] hover:border-[#4c95cd] hover:text-[#0c264e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4c95cd]">Browse companies</button>
          <button type="button" onClick={() => openNewResearch('')} className="cursor-pointer rounded-full border border-[#cfe0f1] bg-white/70 px-3.5 py-1.5 font-semibold text-[#355678] hover:border-[#4c95cd] hover:text-[#0c264e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4c95cd]">Import</button>
        </div>

        <ol aria-label="Workflow" data-testid="workflow" className="mx-auto mt-6 grid max-w-[860px] grid-cols-6 gap-2 max-[700px]:grid-cols-3">
          {([
            ['Discover', SearchIcon, `${data.directory.rows.length} saved companies`],
            ['Research', ScanSearch, `${data.prospects.length} researched`],
            ['Build', Hammer, '3 proof types'],
            ['Verify', ShieldCheck, data.proof ? '49 sections verified' : 'No proof yet'],
            ['Write', PenLine, data.email ? `${data.email.variations.length} drafts` : 'Needs a proof'],
            ['Review', UserCheck, 'Nothing auto-sent'],
          ] as const).map(([label, Icon, note], i) => (
            <li key={label}>
              <button type="button" aria-label={`Step ${i + 1}, ${label}: ${note}`} onClick={() => openStage(label)} className="group flex h-full w-full flex-col items-center gap-1.5 rounded-2xl border border-white bg-white/75 px-2 py-3 text-center shadow-[0_6px_18px_#17438010] hover:border-[#9fcdf5] hover:bg-white">
                <span className="flex size-9 items-center justify-center rounded-full bg-[#e6f3ff] text-[#1264b5] group-hover:bg-[#189bff] group-hover:text-white"><Icon className="size-[18px]" aria-hidden="true" /></span>
                <span className="text-[13px] font-bold text-[#0c264e]"><span className="text-[#7b8ea8]">{i + 1}</span> {label}</span>
                <span className="text-[11px] leading-tight text-[#536783]">{note}</span>
              </button>
            </li>
          ))}
        </ol>

        <nav aria-label="Shortcuts" className="mx-auto mb-[45px] mt-5 flex flex-wrap justify-center gap-[5px] max-[600px]:mb-[34px] max-[600px]:mt-6 max-[600px]:justify-between max-[600px]:gap-0">
          {SHORTCUTS.map((s) => (
            <button
              key={s.id}
              onClick={() => (panel === s.id ? setPanel(null) : show(s.id))}
              aria-pressed={panel === s.id}
              className={cn('flex items-center gap-[7px] rounded-[70px] px-[13px] py-2.5 text-[14px] font-bold text-[#253e5c] hover:bg-white/70 max-[600px]:flex-col max-[600px]:px-[3px] max-[600px]:py-1 max-[600px]:text-[11px]', panel === s.id && 'bg-white/80 text-[#1264b5]')}
            >
              <Icon path={s.path} className="max-[600px]:size-5" />
              {s.label}
            </button>
          ))}
        </nav>

        <div ref={out} className="scroll-mt-6">
          {panel === null && data.proof && (
            <div className="rounded-[22px] border border-[#e3ecf5] bg-white/80 px-[22px] py-[18px] shadow-[0_6px_30px_#00206006] max-[600px]:p-3.5">
              <button className={cn(hit, 'p-0')} onClick={() => show('proof')}>
                <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[#102b50] text-[#c7eaff] max-[600px]:size-[35px]">
                  <svg viewBox="0 0 28 28" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className="w-7"><path d="M3 12v4m5-8v12m6-17v22m6-16v10m5-7v4" /></svg>
                </span>
                <strong className="flex-1 text-[16px] max-[600px]:text-[14px]">{data.proof.company}<small className="mt-1.5 block text-[13px] font-bold text-[#536783]">Try six questions for its voice agent.</small></strong>
                <span className={more}>Try demo →</span>
              </button>
            </div>
          )}

          {panel === 'search' && (
            <Card
              title={showingLive ? `${liveHits.length} companies found` : typed.length ? `${typed.length} website${typed.length === 1 ? '' : 's'}` : `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`}
              onClose={() => setPanel(null)}
              caption={showingLive ? `Live web search via Olostep · ${live?.note ?? ''} · Results are not leads until researched` : `Saved list · ${data.directory.source} · captured ${data.directory.capturedAt} · not a live web search`}
            >
              {data.mode === 'captured' && query.trim() && !typed.length && (
                <p className="mt-1 text-[12.5px] text-[#536783]" data-testid="live-off">Live web search is off in saved mode. Showing the saved list.</p>
              )}
              {live?.state === 'confirm' && (
                <div className="my-3 space-y-2 rounded-[16px] bg-[#eef8ff] p-3.5 text-[14px]" data-testid="live-confirm">
                  <p>Search the web for “{query}” · <b>{data.searchCredits} credits</b></p>
                  <input type="password" value={token} onChange={(e) => setToken(e.target.value)} aria-label="Operator token" placeholder="Operator token" className="h-9 w-full rounded-full border border-[#cfe0f1] bg-white px-4 text-[13px] outline-none" />
                  <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I approve spending up to {data.searchCredits} credits.</label>
                  <div className="flex flex-wrap gap-2">
                    <button disabled={!agree || token.length < 24} onClick={runLive} className="rounded-full bg-[#071d3b] px-4 py-2 text-[13px] font-bold text-white disabled:opacity-40">Search the web</button>
                    <button onClick={() => setLive(null)} className="rounded-full bg-white px-4 py-2 text-[13px] font-bold text-[#253e5c]">Search saved list instead</button>
                  </div>
                </div>
              )}
              {live?.state === 'running' && <p className="flex items-center gap-2 py-4 text-[14px]"><Loader2 className="size-4 animate-spin" /> Searching the web…</p>}
              {live?.state === 'error' && <p className="py-3 text-[14px] text-[#8c2f22]">{live.note}</p>}

              {typed.length > 0 ? (
                typed.map((d) => (
                  <div key={d} className={hit}>
                    <strong className="flex-1 text-[16px]">{d}<small className="mt-1.5 block text-[13px] font-normal text-[#536783]">{known.has(d) ? 'Already researched' : 'Website to research'}</small></strong>
                    {known.has(d) ? <Link className={more} href={`/prospects/${d}`}>Open →</Link> : <SelectBox on={selected.includes(d)} onClick={() => toggle(d)} label={d} />}
                  </div>
                ))
              ) : showingLive ? (
                liveHits.slice(page * PAGE, page * PAGE + PAGE).map((h) => (
                  <div key={h.domain} className={hit} data-testid="live-hit">
                    <strong className="min-w-0 flex-1 text-[16px] max-[600px]:text-[14px]">{h.title ?? h.domain}<small className="mt-1.5 block truncate text-[13px] font-normal text-[#536783]">{h.domain}{h.description ? ` · ${h.description}` : ''}</small></strong>
                    <a href={h.sources[0]} target="_blank" rel="noreferrer noopener" className={more}>Source ↗</a>
                    <SelectBox on={selected.includes(h.domain)} onClick={() => toggle(h.domain)} label={h.domain} />
                  </div>
                ))
              ) : live?.state !== 'confirm' && live?.state !== 'running' ? (
                matches.length === 0 ? (
                  <p className="py-4 text-[15px] text-[#455c78]" data-testid="no-match">No match in the saved list. Try a shorter search, or enter a website.</p>
                ) : (
                  matches.slice(page * PAGE, page * PAGE + PAGE).map((c) => {
                    const r = c.researched
                    return (
                      <div key={c.name + c.ycUrl} className={hit} data-testid="sky-hit">
                        <strong className="min-w-0 flex-1 text-[16px] max-[600px]:text-[14px]">
                          {c.name}
                          <small className="mt-1.5 block truncate text-[13px] font-normal text-[#536783] max-[600px]:text-[12px]">{c.oneLiner}</small>
                          <span className="mt-1.5 flex flex-wrap gap-1.5">
                            {!r && <Tag>Match</Tag>}
                            {r && <Tag tone="blue">Researched · {r.state}</Tag>}
                            {r?.verified && <Tag tone="navy">Verified proof</Tag>}
                            {r && r.intent !== 'none' && <Tag tone="amber">Buying intent: {r.intent}</Tag>}
                            {c.status && c.status !== 'Active' && <Tag>{c.status}</Tag>}
                          </span>
                        </strong>
                        {r ? (
                          <Link href={`/prospects/${c.domain}`} className={more}>Open →</Link>
                        ) : (
                          <>
                            {c.ycUrl && <a href={c.ycUrl} target="_blank" rel="noreferrer noopener" className={cn(more, 'max-[600px]:hidden')}>YC ↗</a>}
                            {c.domain && <SelectBox on={selected.includes(c.domain)} onClick={() => toggle(c.domain!)} label={c.name} />}
                          </>
                        )}
                      </div>
                    )
                  })
                )
              ) : null}

              {!typed.length && pages > 1 && (
                <div className="flex items-center justify-between pt-3 text-[13px] text-[#536783]">
                  <span>{page * PAGE + 1}–{Math.min(total, page * PAGE + PAGE)} of {total}</span>
                  <span className="flex gap-1">
                    <button aria-label="Previous page" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="grid size-8 place-items-center rounded-full bg-white/80 disabled:opacity-40"><ChevronLeft className="size-4" /></button>
                    <button aria-label="Next page" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} className="grid size-8 place-items-center rounded-full bg-white/80 disabled:opacity-40"><ChevronRight className="size-4" /></button>
                  </span>
                </div>
              )}

              {selected.length > 0 && (
                <div className="sticky bottom-3 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[#071d3b] px-4 py-3 text-[14px] text-white" data-testid="selection-bar">
                  <span><b>{selected.length} selected</b> · est. {selected.length * data.researchCredits} credits</span>
                  <span className="flex gap-2">
                    <button onClick={() => setSelected([])} className="rounded-full px-3 py-1.5 text-[13px] text-[#c7eaff]">Clear</button>
                    <button onClick={() => openNewResearch(selected.join('\n'))} className="rounded-full bg-[#c7edff] px-4 py-1.5 text-[13px] font-bold text-[#061a37]">Review and research</button>
                  </span>
                </div>
              )}
            </Card>
          )}

          {panel === 'signals' && (
            <Card title="Competitor signals" onClose={() => setPanel(null)} caption={<>{data.signals.listed} public issues re-checked with the stage rules · Before: 0 qualified, no stages · <Link href="/discover" className="underline">All signals</Link></>}>
              <div className="mt-2 grid grid-cols-4 gap-2 max-[600px]:grid-cols-2" data-testid="signal-stages">
                {[['research_needed', 'Research needed'], ['opportunity', 'Opportunity'], ['outreach_ready', 'Outreach ready'], ['dismissed', 'Dismissed']].map(([k, l]) => (
                  <div key={k} className="rounded-2xl bg-[#eef6ff] px-3 py-2.5"><strong className="block font-display text-[24px] leading-none">{data.signals.stages[k!] ?? 0}</strong><span className="text-[12px] font-semibold text-[#536783]">{l}</span></div>
                ))}
              </div>
              <div className="mt-3 divide-y divide-[#0c264e]/10">
                {data.signals.items.map((s) => (
                  <details key={s.url} className="group py-3" data-testid="signal-item">
                    <summary className="flex cursor-pointer list-none items-start gap-3 rounded-lg hover:bg-[#f3f8ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4c95cd]">
                      <span className="min-w-0 flex-1">
                        <strong className="block text-[15px] max-[600px]:text-[14px]">{s.summary}</strong>
                        <span className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                          <span className={cn('rounded-full px-2 py-0.5', s.stage === 'dismissed' ? 'bg-[#eef1f5] text-[#5d6f86]' : 'bg-[#e1f0ff] text-[#0c4f9c]')}>{s.stageLabel}</span>
                          {s.categories.map((c) => <span key={c} className="rounded-full border border-[#d7e3f0] px-2 py-0.5 text-[#455c78]">{c}</span>)}
                        </span>
                      </span>
                      <span aria-hidden="true" className="mt-1 text-[#7b8ea8] transition group-open:rotate-90">›</span>
                    </summary>
                    <div className="mt-2 space-y-1.5 pl-0.5 text-[13px] text-[#455c78]">
                      <p><b className="text-[#142f4f]">Why:</b> {s.reason}</p>
                      <p><b className="text-[#142f4f]">Where:</b> {s.layer} · <b className="text-[#142f4f]">Olostep test:</b> {s.tested}</p>
                      {s.next && <p><b className="text-[#142f4f]">Next:</b> {s.next}. Needs live mode with your Olostep key; nothing was researched for this issue in the saved data.</p>}
                      <p><b className="text-[#142f4f]">Original:</b> <a href={s.url} target="_blank" rel="noreferrer noopener" className="underline">{s.title} ↗</a> <span className="text-[#7b8ea8]">· untested competitor-reported claim</span></p>
                    </div>
                  </details>
                ))}
              </div>
            </Card>
          )}

          {panel === 'prospects' && (
            <Card title={`${data.prospects.length} reviewed`} onClose={() => setPanel(null)} caption={<>Your research queue · <Link href="/prospects" className="underline">Open queue</Link> · <Link href="/switchboard" className="underline">Map view</Link></>}>
              {data.prospects.map((p) => (
                <div key={p.domain} className={hit}>
                  <strong className="min-w-0 flex-1 text-[16px] max-[600px]:text-[14px]">{p.name}{p.live && <span className="ml-2 rounded bg-[#ddf4ff] px-1 font-mono text-[10px] text-[#075798]">LIVE</span>}<small className="mt-1.5 block text-[13px] font-normal text-[#536783]">{p.label}{p.rows ? ` · ${p.rows} sections` : ''}</small></strong>
                  {p.demo ? <button onClick={() => show('proof')} className={more}>Try sample →</button> : <Link href={`/prospects/${p.domain}`} className={more}>Why? →</Link>}
                </div>
              ))}
            </Card>
          )}

          {panel === 'proof' && data.proof && (
            <Card title={`Test answers · ${data.proof.company}`} onClose={() => setPanel(null)} caption={<>{data.proof.notice}{data.proof.token && <> · <Link href={`/preview/${data.proof.token}`} className="underline">Full proof</Link></>}</>}>
              <p className="mt-1 text-[14px] text-[#536783]">Can an AI agent answer customer questions using only verified website information? Pick a question.</p>
              <div data-testid="sky-proof">
                {data.proof.answers.map((x, k) => (
                  <div key={x.question}>
                    <button aria-expanded={k === qa} onClick={() => setQa(k === qa ? -1 : k)} className={cn('flex w-full items-center justify-between gap-3 border-b border-[#e7eef7] py-[15px] text-left text-[18px] leading-[1.35] max-[600px]:text-[16px]', k === qa && 'font-bold text-[#1559a0]')}>
                      {x.question}<span className="text-[22px] text-[#7790ae]">{k === qa ? '−' : '+'}</span>
                    </button>
                    {k === qa && (
                      <div className="my-2 rounded-[15px] bg-[#eef8ff] px-[23px] py-5 leading-[1.55] max-[600px]:text-[16px]">
                        {x.answer}
                        {x.answered ? (
                          x.citations[0] && <><br /><a target="_blank" rel="noreferrer noopener" href={x.citations[0].sourceUrl} className="mt-[11px] inline-block text-[14px] text-[#175888]">Read source ↗</a></>
                        ) : (
                          <p className="mt-2 text-[14px] font-bold" data-testid="declined">Declined · no verified answer</p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {data.email && <button onClick={() => show('email')} className="mt-4 flex items-center gap-[18px] rounded-[40px] bg-[#0c264e] px-5 py-3 text-[15px] font-bold text-white">Read the email <span aria-hidden="true">→</span></button>}
            </Card>
          )}

          {panel === 'email' && data.email && <EmailPanel email={data.email} onClose={() => setPanel(null)} />}

          {panel === 'history' && (
            <Card title="Recent work" onClose={() => setPanel(null)} caption={<>No emails sent · <Link href="/activity" className="underline">Activity</Link> · <Link href="/credits" className="underline">Credits</Link></>}>
              {data.history.map((h) => (
                <div key={h.id} className={hit}>
                  <strong className="flex-1 text-[16px]">{h.label}{h.live && <span className="ml-2 rounded bg-[#ddf4ff] px-1 font-mono text-[10px] text-[#075798]">LIVE</span>}<small className="mt-1.5 block text-[13px] font-normal text-[#536783]">{h.date} · {h.summary}</small></strong>
                </div>
              ))}
            </Card>
          )}
        </div>
        <p className="mt-10 text-center text-[13px] text-[#536783]" data-testid="home-footer">
          <OlostepLink to="website" from="home-powered-by" className="hover:text-ink">Powered by <b className="text-[#0c528d]">Olostep</b></OlostepLink>
          <span aria-hidden> · </span>
          <OlostepLink to="docs" from="home-footer-docs" className="hover:text-ink">Olostep docs</OlostepLink>
        </p>
      </main>
      <NewResearchDialog open={researchOpen} onOpenChange={setResearchOpen} ctx={data.research} />
    </div>
  )
}

function SelectBox({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} role="checkbox" aria-checked={on} aria-label={`Select ${label}`} className={cn('grid size-7 shrink-0 place-items-center rounded-[9px] border', on ? 'border-[#071d3b] bg-[#071d3b] text-white' : 'border-[#c9d8e8] bg-white text-transparent hover:border-[#4c95cd]')}>
      <Check className="size-4" strokeWidth={2.5} />
    </button>
  )
}

function Tag({ children, tone }: { children: React.ReactNode; tone?: 'blue' | 'navy' | 'amber' }) {
  return <span className={cn('rounded-full px-2 py-0.5 text-[11.5px] font-bold', tone === 'blue' ? 'bg-[#ddf4ff] text-[#075798]' : tone === 'navy' ? 'bg-[#0c264e] text-[#c7edff]' : tone === 'amber' ? 'bg-[#fff6e0] text-[#8a5a0a]' : 'bg-[#eef3f9] text-[#536783]')}>{children}</span>
}

const CHANNEL: Record<string, string> = { cold_email: 'Email', linkedin_connect: 'LinkedIn connect', linkedin_dm: 'LinkedIn DM', follow_up_1: 'Follow-up 1', follow_up_2: 'Follow-up 2' }
const ANGLE: Record<string, string> = { result: 'Result', observation: 'Observation', business: 'Opportunity' }

/** Founder-style variations from the verified-fact library. Drafts only: nothing here sends. */
function EmailPanel({ email, onClose }: { email: NonNullable<SkyData['email']>; onClose: () => void }) {
  const options = email.variations.length ? email.variations : [{ label: 'Draft', channel: 'cold_email', subject: email.subject, body: email.body, passed: true, checks: [] }]
  const [i, setI] = useState(0)
  const v = options[Math.min(i, options.length - 1)]!
  return (
    <Card title={`To ${email.company} · Unsent draft`} onClose={onClose} caption={<>Never sent from SwitchSignal · a proposed time is a suggestion, no calendar was checked · <Link href={`/outreach?prospect=${email.domain}`} className="underline">Edit and validate</Link></>}>
      <div role="tablist" aria-label="Draft variations" className="mt-2 flex flex-wrap gap-2">
        {options.map((o, k) => (
          <button key={k} role="tab" aria-selected={k === i} onClick={() => setI(k)} className={cn('rounded-full border px-3 py-1 text-[13px] font-semibold', k === i ? 'border-[#0c264e] bg-[#0c264e] text-white' : 'border-[#0c264e]/20 text-[#0c264e]')}>
            {o.label}
            {o.channel !== 'cold_email' && <span className="sr-only"> ({CHANNEL[o.channel]})</span>}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-[#0c264e]/60">{CHANNEL[v.channel] ?? v.channel} · {v.passed ? 'all checks passed' : 'checks failed'}</p>
      {v.subject && <p className="mt-1 font-display text-[22px] font-bold tracking-[-0.03em]">{v.subject}</p>}
      <p className="mt-3 whitespace-pre-line text-[17px] leading-[1.55] max-[600px]:text-[15px]" data-testid="sky-email">{v.body}</p>
      {email.subjects.length > 0 && (
        <div className="mt-4 border-t border-[#0c264e]/10 pt-3" data-testid="sky-subjects">
          <p className="text-[13px] font-semibold text-[#0c264e]/60">Subject lines</p>
          <ul className="mt-1 space-y-1 text-[15px]">
            {email.subjects.map((s) => (
              <li key={s.text}><span className="text-[#0c264e]/60">{ANGLE[s.angle] ?? s.angle}:</span> {s.text}</li>
            ))}
          </ul>
        </div>
      )}
      {v.checks.length > 0 && <p className="mt-3 text-[13px] text-[#0c264e]/60">{v.checks.join(' · ')}</p>}
    </Card>
  )
}

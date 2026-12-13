'use client'

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { History, Mail, Plus, RotateCcw, Play } from 'lucide-react'
import type { Board, BoardCompany, BoardNode, Outcome } from '@/lib/board'
import { cn } from '@/lib/utils'
import { openNewResearch } from '@/components/shell/new-research'
import { SwitchboardDetail } from './detail'

// Geometry in SVG units. The map scales with its container; nodes are HTML positioned in percentages.
const W = 1260
const TOP = 54
const ROW = 63
const START = 245
const STAGE_X = [0, 410, 706, 1027]
const MAX_PER_GROUP = 4

const TONE: Record<Outcome, { stroke: string; fill: string; ring: string; text: string }> = {
  ready: { stroke: '#16835d', fill: '#e2f4e8', ring: '#16835d', text: 'text-[#0f5f43]' },
  waiting: { stroke: '#d98a26', fill: '#fff1ce', ring: '#d98a26', text: 'text-[#8a4f08]' },
  partial: { stroke: '#d98a26', fill: '#fff1ce', ring: '#d98a26', text: 'text-[#8a4f08]' },
  weak: { stroke: '#90928f', fill: '#eeeee8', ring: '#7d807c', text: 'text-[#4f524e]' },
  skipped: { stroke: '#90928f', fill: '#eeeee8', ring: '#7d807c', text: 'text-[#4f524e]' },
  failed: { stroke: '#b74838', fill: '#f9e7e3', ring: '#b74838', text: 'text-[#8c2f22]' },
}

const STATE_PILL: Record<Outcome, string> = {
  ready: 'bg-[#e2f4e8] text-[#0f5f43]',
  waiting: 'bg-[#fff1ce] text-[#8a4f08]',
  partial: 'bg-[#fff1ce] text-[#8a4f08]',
  weak: 'bg-[#eeeee8] text-[#4f524e]',
  skipped: 'bg-[#eeeee8] text-[#4f524e]',
  failed: 'bg-[#f9e7e3] text-[#8c2f22]',
}

export function Avatar({ c, size = 30 }: { c: Pick<BoardCompany, 'initial' | 'color' | 'name'>; size?: number }) {
  return (
    <span aria-hidden="true" className="inline-grid shrink-0 place-items-center rounded-full font-display font-bold text-white" style={{ background: c.color, width: size, height: size, fontSize: size * 0.53 }}>
      {c.initial}
    </span>
  )
}

export function StatePill({ outcome, label, className }: { outcome: Outcome; label: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-[13px] font-medium', STATE_PILL[outcome], className)}>
      <span className="size-[7px] rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  )
}

interface Layout {
  H: number
  companies: Array<{ c: BoardCompany; y: number }>
  hidden: number
  nodes: Array<{ n: BoardNode; x: number; y: number }>
  paths: Array<{ key: string; d: string; outcome: Outcome }>
  stamp: { x: number; y: number; drafts: number } | null
}

function layout(board: Board): Layout {
  // Large runs: show a few companies per outcome; the rest stay one click away in the table.
  const crowded = board.companies.length > 10
  const visible: BoardCompany[] = []
  const counts = new Map<Outcome, number>()
  for (const c of board.companies) {
    const n = counts.get(c.outcome) ?? 0
    if (!crowded || n < MAX_PER_GROUP) visible.push(c)
    counts.set(c.outcome, n + 1)
  }
  const companies = visible.map((c, i) => ({ c, y: TOP + ROW * i }))
  const H = Math.max(360, TOP + ROW * (companies.length - 1) + 70)
  const yOf = new Map(companies.map((x) => [x.c.key, x.y]))
  const nodes = board.nodes
    .map((n) => {
      const ys = n.members.map((k) => yOf.get(k)).filter((y): y is number => y != null)
      if (!ys.length) return null
      const y = n.outcome === 'ready' && ys.length === 1 ? ys[0]! : ys.reduce((a, b) => a + b, 0) / ys.length
      return { n, x: STAGE_X[n.stage]!, y }
    })
    .filter((x): x is { n: BoardNode; x: number; y: number } => !!x)
  const paths = companies.map(({ c, y }) => {
    const group = nodes.filter((x) => x.n.members.includes(c.key)).sort((a, b) => a.n.stage - b.n.stage)
    const first = group[0]
    if (!first) return { key: c.key, d: `M${START} ${y} H${START + 60}`, outcome: c.outcome }
    const gx = first.x - 15
    let d = Math.abs(y - first.y) < 1 ? `M${START} ${y} H${gx}` : `M${START} ${y} H${gx - 190} C${gx - 125} ${y} ${gx - 125} ${first.y} ${gx - 60} ${first.y} H${gx}`
    const last = group.at(-1)!
    if (last !== first) d += ` H${last.x}`
    return { key: c.key, d, outcome: c.outcome }
  })
  const ready = nodes.find((x) => x.n.id === 'ready-review')
  const drafts = board.companies.filter((c) => c.outcome === 'ready').reduce((n, c) => n + c.drafts, 0)
  const stamp = ready && drafts > 0 && ready.y + 190 + 60 <= H ? { x: ready.x - 45, y: ready.y + 192, drafts } : null
  return { H, companies, hidden: board.companies.length - visible.length, nodes, paths, stamp }
}

export function Switchboard({ boards, initialBoard, embedded = false }: { boards: Board[]; initialBoard?: string; embedded?: boolean }) {
  const [boardId, setBoardId] = useState(initialBoard ?? boards[0]!.id)
  const board = boards.find((b) => b.id === boardId) ?? boards[0]!
  const [selected, setSelected] = useState<{ kind: 'company' | 'node'; id: string } | null>(board.readyKey ? { kind: 'company', id: board.readyKey } : board.companies[0] ? { kind: 'company', id: board.companies[0].key } : null)
  const [hover, setHover] = useState<string | null>(null)
  const [replay, setReplay] = useState(0)
  const detailRef = useRef<HTMLDivElement>(null)
  const L = useMemo(() => layout(board), [board])

  const activeKeys = useMemo(() => {
    if (hover) return new Set([hover])
    if (!selected) return null
    if (selected.kind === 'company') return new Set([selected.id])
    return new Set(board.nodes.find((n) => n.id === selected.id)?.members ?? [])
  }, [selected, hover, board])

  const company = selected?.kind === 'company' ? board.companies.find((c) => c.key === selected.id) : undefined
  const node = selected?.kind === 'node' ? board.nodes.find((n) => n.id === selected.id) : undefined
  const readyCompany = board.companies.find((c) => c.key === board.readyKey)

  function choose(kind: 'company' | 'node', id: string, scroll = false) {
    setSelected({ kind, id })
    if (scroll) requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }

  function switchBoard(id: string) {
    const next = boards.find((b) => b.id === id)!
    setBoardId(id)
    setSelected(next.readyKey ? { kind: 'company', id: next.readyKey } : next.companies[0] ? { kind: 'company', id: next.companies[0].key } : null)
    setReplay((r) => r + 1)
  }

  const dim = (keys: string[]) => (activeKeys ? !keys.some((k) => activeKeys.has(k)) : false)

  return (
    <div className="space-y-6">
      {!embedded && <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(30px,3.4vw,48px)] font-bold leading-[1.08] tracking-[-0.055em] text-ink" data-testid="board-headline">
            {board.headline}
          </h1>
          <p className="mt-2 text-[15.5px] text-muted">{board.subline}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button onClick={() => openNewResearch('')} className="inline-flex h-11 items-center gap-1.5 rounded-full border border-forest/30 bg-surface-warm px-5 text-[15px] font-medium text-forest hover:border-forest">
            <Plus className="size-4" /> New research
          </button>
          {readyCompany?.proofToken ? (
            <Link href={`/preview/${readyCompany.proofToken}`} className="inline-flex h-11 items-center gap-1.5 rounded-full border border-forest-dark bg-lime px-6 text-[15px] font-semibold text-forest shadow-[0_3px_0_#102e28] transition-transform hover:-translate-y-px">
              Review proof <span aria-hidden="true">↗</span>
            </Link>
          ) : (
            <Link href="/proof-lab" className="inline-flex h-11 items-center gap-1.5 rounded-full border border-forest-dark bg-lime px-6 text-[15px] font-semibold text-forest shadow-[0_3px_0_#102e28]">
              Open Proof Lab <span aria-hidden="true">↗</span>
            </Link>
          )}
        </div>
      </div>}

      <div className="flex flex-wrap items-center gap-2">
        {boards.length > 1 && (
          <div className="inline-flex rounded-full border border-line bg-surface-warm p-1" role="group" aria-label="Which results to show">
            {boards.map((b) => (
              <button key={b.id} onClick={() => switchBoard(b.id)} aria-pressed={b.id === board.id} className={cn('inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium transition-colors', b.id === board.id ? 'bg-forest text-white' : 'text-ink-2 hover:bg-subtle')}>
                {b.id !== boards[0]!.id && <History className="size-3.5" />}
                <span className="hidden sm:inline">{b.label}</span>
                <span className="sm:hidden">{b.id === boards[0]!.id ? 'Latest' : 'Benchmark'}</span>
              </button>
            ))}
          </div>
        )}
        <button onClick={() => setReplay((r) => r + 1)} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-medium text-ink-2 hover:bg-subtle" title="Replays the drawing of a completed, recorded run. Nothing is re-run.">
          <Play className="size-3.5" /> Replay research
        </button>
        {selected && (
          <button onClick={() => setSelected(null)} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-medium text-ink-2 hover:bg-subtle">
            <RotateCcw className="size-3.5" /> Reset selection
          </button>
        )}
        <span className="ml-auto text-[13px] text-muted" aria-live="polite">
          {replay > 0 ? `Replay of the recorded run · captured ${board.companies[0] ? new Date(board.companies[0].capturedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}` : `${board.companies.length} companies · ${board.nodes.length} decision points`}
        </span>
      </div>

      {/* Desktop and tablet: the branching map. */}
      <div className="dot-canvas relative hidden overflow-hidden rounded-[17px] border border-[#d9d9ca] min-[900px]:block" data-testid="switchboard-map">
        <svg key={`paths-${replay}-${board.id}`} viewBox={`0 0 ${W} ${L.H}`} className="block w-full" role="img" aria-label={`Research routes for ${board.companies.length} companies`}>
          {L.paths.map((p, i) => {
            const on = activeKeys?.has(p.key)
            return (
              <path
                key={p.key}
                d={p.d}
                fill="none"
                stroke={TONE[p.outcome].stroke}
                strokeWidth={on ? 8 : 7}
                strokeLinecap="round"
                pathLength={1}
                data-company={p.key}
                data-active={on ? 'true' : undefined}
                style={{ strokeDasharray: 1, opacity: activeKeys ? (on ? 1 : 0.3) : 0.8, transition: 'opacity 250ms, stroke-width 200ms', animation: `draw-path 900ms cubic-bezier(.4,.1,.2,1) ${180 + i * 110}ms both`, ['--len' as string]: 1 }}
              />
            )
          })}
        </svg>

        {L.companies.map(({ c, y }, i) => {
          const sel = selected?.kind === 'company' && selected.id === c.key
          return (
            <button
              key={c.key}
              data-testid={`node-${c.domain}`}
              aria-pressed={sel}
              aria-label={`${c.name}: ${c.stateLabel}`}
              onClick={() => choose('company', c.key, true)}
              onMouseEnter={() => setHover(c.key)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(c.key)}
              onBlur={() => setHover(null)}
              className={cn(
                'absolute left-[2.5%] flex w-[19%] -translate-y-1/2 items-center gap-2.5 rounded-full border px-3 py-2 text-left font-bold tracking-[-0.01em] text-ink transition-[background,box-shadow,opacity] duration-200',
                sel ? 'border-2 border-forest bg-[#e6fe9e] shadow-[0_3px_0_#153e35]' : 'border-[#bcbfb3] bg-surface-warm hover:border-forest/60',
                activeKeys && !activeKeys.has(c.key) && 'opacity-60',
              )}
              style={{ top: `${(y / L.H) * 100}%`, fontSize: 'clamp(13px,1.15vw,17px)', animation: `node-in 320ms ease-out ${i * 70}ms backwards` }}
            >
              <Avatar c={c} size={30} />
              <span className="min-w-0 truncate">{c.name}</span>
              {sel && <span className="ml-auto text-forest" aria-hidden="true">↗</span>}
            </button>
          )
        })}

        {L.nodes.map(({ n, x, y }, i) => {
          const t = TONE[n.outcome]
          const sel = selected?.kind === 'node' && selected.id === n.id
          return (
            <button
              key={n.id}
              data-testid={`decision-${n.id}`}
              aria-pressed={sel}
              aria-label={`${n.title}: ${n.sub}. ${n.members.length} compan${n.members.length === 1 ? 'y' : 'ies'}`}
              onClick={() => choose('node', n.id, true)}
              className={cn('absolute flex -translate-y-1/2 items-center gap-2.5 rounded-[12px] border px-3 py-2 text-left transition-[opacity,box-shadow] duration-200 hover:shadow-[0_3px_0_rgba(22,63,54,0.25)]', sel && 'shadow-[0_3px_0_#153e35] ring-2 ring-forest', dim(n.members) && 'opacity-35')}
              style={{ left: `${((x - 15) / W) * 100}%`, top: `${(y / L.H) * 100}%`, background: t.fill, borderColor: t.stroke, animation: `node-in 320ms ease-out ${350 + i * 90}ms backwards` }}
            >
              <span className="size-[18px] shrink-0 rounded-full border-[4px] bg-white" style={{ borderColor: t.ring }} aria-hidden="true" />
              <span className="leading-tight">
                <span className="block font-display text-[clamp(13px,1.2vw,17px)] font-bold tracking-[-0.02em] text-ink">{n.title}</span>
                <span className="block text-[clamp(11px,0.95vw,13.5px)] text-[#4c584f]">{n.sub}</span>
              </span>
            </button>
          )
        })}

        {L.stamp && (
          <div className="absolute w-[10.5%]" style={{ left: `${(L.stamp.x / W) * 100}%`, top: `${(L.stamp.y / L.H) * 100}%`, transform: 'translate(-50%,-50%) rotate(-7deg)' }}>
            <Link
              href="/outreach"
              className="relative grid aspect-square w-full place-items-center rounded-full border-2 border-forest bg-lime text-forest"
              style={{ animation: 'stamp-in 420ms cubic-bezier(.3,1.4,.5,1) 1.4s both' }}
              aria-label={`${L.stamp.drafts} drafts, unsent. Open Outreach`}
            >
              <span className="absolute inset-[7%] rounded-full border-2 border-dotted border-forest" aria-hidden="true" />
              <span className="flex flex-col items-center gap-0.5">
                <Mail className="size-[clamp(22px,2.8vw,40px)]" strokeWidth={2.2} />
                <span className="font-display text-[clamp(10px,1vw,14px)] font-bold tracking-[0.06em]">UNSENT</span>
              </span>
            </Link>
          </div>
        )}

        {L.hidden > 0 && (
          <Link href="/prospects" className="absolute bottom-3 left-[2.5%] rounded-full bg-forest px-3 py-1.5 text-[13px] font-medium text-white">
            + {L.hidden} more in the table
          </Link>
        )}
      </div>

      {/* Phones: the same journeys as a vertical list. */}
      <div className="dot-canvas grid gap-2 rounded-[17px] border border-[#d9d9ca] p-2.5 min-[900px]:hidden" data-testid="switchboard-list">
        {board.companies.map((c) => {
          const sel = selected?.kind === 'company' && selected.id === c.key
          return (
            <button key={c.key} onClick={() => choose('company', c.key, true)} aria-pressed={sel} aria-label={`${c.name}: ${c.stateLabel}`} className={cn('flex items-center gap-3 rounded-full border px-3 py-2.5 text-left', sel ? 'border-2 border-forest bg-[#e6fe9e] shadow-[0_3px_0_#153e35]' : 'border-[#bcbfb3] bg-surface-warm')}>
              <Avatar c={c} size={30} />
              <span className="font-bold text-ink">{c.name}</span>
              <span className={cn('ml-auto text-[13px] font-semibold', TONE[c.outcome].text)}>{c.stateLabel}</span>
            </button>
          )
        })}
      </div>

      <div ref={detailRef} className="scroll-mt-24">
        <SwitchboardDetail company={company} node={node} board={board} onPick={(k) => choose('company', k)} />
      </div>
    </div>
  )
}

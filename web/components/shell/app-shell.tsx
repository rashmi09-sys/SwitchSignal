'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Activity, ChevronDown, Coins, LayoutGrid, Menu, Plus, Search, Settings, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Logo } from './logo'
import { CommandMenu, type SearchItem } from './command-menu'
import { NewResearchDialog, type ResearchContext } from './new-research'

export interface ShellInfo {
  mode: 'captured' | 'live'
  modeReason: string
  balance: { value: number; asOf: string }
  engineCommit: string | null
  research: ResearchContext
}

const MAIN = [
  { href: '/switchboard', label: 'Switchboard' },
  { href: '/discover', label: 'Discover' },
  { href: '/prospects', label: 'Prospects' },
  { href: '/proof-lab', label: 'Proof Lab' },
  { href: '/outreach', label: 'Outreach' },
] as const

const WORKSPACE = [
  { href: '/overview', label: 'Overview', icon: LayoutGrid, note: 'Metrics and next actions' },
  { href: '/activity', label: 'Activity', icon: Activity, note: 'Every request and engine step' },
  { href: '/credits', label: 'Credits', icon: Coins, note: 'Spend by phase, duplicates' },
  { href: '/settings', label: 'Settings', icon: Settings, note: 'Data mode, limits, connection' },
] as const

const TITLES: Record<string, string> = {
  switchboard: 'Switchboard', overview: 'Overview', discover: 'Discover', prospects: 'Prospects', 'proof-lab': 'Proof Lab', outreach: 'Outreach', activity: 'Activity', credits: 'Credits', settings: 'Settings',
}

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/')

function Breadcrumbs({ pathname, names }: { pathname: string; names: Record<string, string> }) {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length < 2) return null
  const crumbs = parts.map((p, i) => ({ href: '/' + parts.slice(0, i + 1).join('/'), label: TITLES[p] ?? names[decodeURIComponent(p)] ?? decodeURIComponent(p) }))
  return (
    <nav aria-label="Breadcrumb" className="mx-auto flex w-[94%] max-w-[1540px] items-center gap-2 pt-4 text-[13px] text-muted">
      {crumbs.map((c, i) => (
        <span key={c.href} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden="true" className="text-faint">/</span>}
          {i === crumbs.length - 1 ? <span className="font-medium text-ink" aria-current="page">{c.label}</span> : <Link href={c.href} className="hover:text-ink">{c.label}</Link>}
        </span>
      ))}
    </nav>
  )
}

function WorkspaceMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  const inWorkspace = WORKSPACE.some((w) => isActive(pathname, w.href))
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn('inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[14px] font-medium transition-colors', inWorkspace ? 'bg-white/15 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white')}
      >
        Workspace <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-50 w-72 overflow-hidden rounded-[14px] border border-line bg-surface p-1.5 text-ink shadow-[0_12px_40px_rgba(16,46,40,0.18)] animate-fade-in">
          <p className="px-3 pb-1 pt-2 text-xs text-muted">Olostep GTM · private workspace</p>
          {WORKSPACE.map((w) => {
            const Icon = w.icon
            return (
              <Link key={w.href} role="menuitem" href={w.href} onClick={() => setOpen(false)} aria-current={isActive(pathname, w.href) ? 'page' : undefined} className={cn('flex items-start gap-3 rounded-[10px] px-3 py-2.5 hover:bg-subtle', isActive(pathname, w.href) && 'bg-lime-soft')}>
                <Icon className="mt-0.5 size-4 text-forest" />
                <span>
                  <span className="block text-[14px] font-medium">{w.label}</span>
                  <span className="block text-xs text-muted">{w.note}</span>
                </span>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function AppShell({ info, search, names, children }: { info: ShellInfo; search: SearchItem[]; names: Record<string, string>; children: React.ReactNode }) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [researchOpen, setResearchOpen] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false)
  }, [pathname])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((o) => !o)
      }
    }
    const onOpenResearch = () => setResearchOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('ss:new-research', onOpenResearch)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('ss:new-research', onOpenResearch)
    }
  }, [])

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 bg-forest text-white">
        <div className="mx-auto flex h-[68px] w-[94%] max-w-[1540px] items-center gap-4">
          <Link href="/switchboard" aria-label="SwitchSignal home" className="shrink-0 rounded-md">
            <Logo />
          </Link>
          <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
            {MAIN.map((it) => {
              const active = isActive(pathname, it.href)
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn('relative inline-flex h-9 items-center whitespace-nowrap rounded-full px-3.5 text-[14.5px] font-medium transition-colors', active ? 'bg-lime text-forest' : 'text-white/80 hover:bg-white/10 hover:text-white')}
                >
                  {it.label}
                </Link>
              )
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setSearchOpen(true)} className="hidden h-9 items-center gap-2 whitespace-nowrap rounded-full border border-white/20 px-3 text-[13.5px] text-white/75 transition-colors hover:border-white/40 hover:text-white min-[1500px]:inline-flex" aria-label="Search (Ctrl or Command K)">
              <Search className="size-4" /> Search <kbd className="rounded bg-white/10 px-1.5 font-mono text-[11px] text-white/70">⌘K</kbd>
            </button>
            <button onClick={() => setSearchOpen(true)} className="grid size-9 place-items-center rounded-full text-white/85 hover:bg-white/10 min-[1500px]:hidden" aria-label="Search">
              <Search className="size-4" />
            </button>
            <Link href="/credits" className="hidden h-9 shrink-0 flex-col justify-center whitespace-nowrap rounded-full px-3 text-right leading-tight hover:bg-white/10 min-[1360px]:flex" title="Historical snapshot from the Olostep dashboard, not live">
              <span className="font-display text-[14px] font-bold tabular">{info.balance.value.toLocaleString('en-US')}</span>
              <span className="text-[10.5px] text-white/60">credits · {info.balance.asOf}</span>
            </Link>
            <Link href="/settings#data-mode" title={info.modeReason} className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 px-3 text-[13px] text-white/85 hover:border-white/40 sm:inline-flex lg:hidden xl:inline-flex">
              <span className={cn('size-2 rounded-full', info.mode === 'live' ? 'bg-lime' : 'bg-white/45')} aria-hidden="true" />
              {info.mode === 'live' ? 'Live research' : 'Captured demo'}
            </Link>
            <button onClick={() => setResearchOpen(true)} aria-label="New research" className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-forest-dark bg-lime px-4 text-[14px] font-semibold text-forest shadow-[0_2px_0_#102e28] transition-transform hover:-translate-y-px active:translate-y-0">
              <Plus className="size-4" /> <span className="hidden sm:inline lg:hidden xl:inline">New research</span>
            </button>
            <div className="hidden lg:block">
              <WorkspaceMenu pathname={pathname} />
            </div>
            <button onClick={() => setMobileOpen(true)} className="grid size-9 place-items-center rounded-full text-white hover:bg-white/10 lg:hidden" aria-label="Open menu">
              <Menu className="size-5" />
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-forest-dark/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-x-0 top-0 rounded-b-[22px] bg-forest px-5 pb-6 pt-4 text-white shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between">
              <Logo />
              <button onClick={() => setMobileOpen(false)} className="grid size-10 place-items-center rounded-full hover:bg-white/10" aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <nav aria-label="Main" className="mt-5 grid gap-1">
              {[...MAIN, ...WORKSPACE].map((it) => (
                <Link key={it.href} href={it.href} aria-current={isActive(pathname, it.href) ? 'page' : undefined} className={cn('rounded-[12px] px-4 py-3 text-[17px] font-medium', isActive(pathname, it.href) ? 'bg-lime text-forest' : 'text-white/90 hover:bg-white/10')}>
                  {it.label}
                </Link>
              ))}
            </nav>
            <p className="mt-4 px-4 text-[13px] text-white/60">
              {info.mode === 'live' ? 'Live research' : 'Captured demo'} · {info.balance.value.toLocaleString('en-US')} credits reported {info.balance.asOf}
            </p>
          </div>
        </div>
      )}

      <Breadcrumbs pathname={pathname} names={names} />
      <main className="mx-auto w-[94%] max-w-[1540px] py-6 sm:py-8">{children}</main>
      <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} items={search} />
      <NewResearchDialog open={researchOpen} onOpenChange={setResearchOpen} ctx={info.research} />
    </div>
  )
}

'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Activity, Coins, FlaskConical, GitBranch, LayoutGrid, Mail, Menu, Plus, Search, Settings, Waves, X } from 'lucide-react'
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
  signals: number
  initials: string
}

const MAIN = [
  { href: '/prospects', label: 'Prospects', icon: LayoutGrid },
  { href: '/discover', label: 'Signals', icon: Waves },
  { href: '/proof-lab', label: 'Proof lab', icon: FlaskConical },
  { href: '/outreach', label: 'Outreach', icon: Mail },
] as const

const WORKSPACE = [
  { href: '/switchboard', label: 'Switchboard', icon: GitBranch, note: 'Every company’s path' },
  { href: '/overview', label: 'Overview', icon: LayoutGrid, note: 'Metrics and next actions' },
  { href: '/activity', label: 'Activity', icon: Activity, note: 'Requests and engine steps' },
  { href: '/credits', label: 'Credits', icon: Coins, note: 'Spend by phase' },
  { href: '/settings', label: 'Settings', icon: Settings, note: 'Mode, limits, connection' },
] as const

const TITLES: Record<string, string> = {
  switchboard: 'Switchboard', overview: 'Overview', discover: 'Signals', prospects: 'Prospects', 'proof-lab': 'Proof Lab', outreach: 'Outreach', activity: 'Activity', credits: 'Credits', settings: 'Settings',
}

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/')

function Breadcrumbs({ pathname, names }: { pathname: string; names: Record<string, string> }) {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length < 2) return null
  const crumbs = parts.map((p, i) => ({ href: '/' + parts.slice(0, i + 1).join('/'), label: TITLES[p] ?? names[decodeURIComponent(p)] ?? decodeURIComponent(p) }))
  return (
    <nav aria-label="Breadcrumb" className="mx-auto flex w-[90%] max-w-[1500px] items-center gap-2 pt-4 text-[13px] text-muted">
      {crumbs.map((c, i) => (
        <span key={c.href} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden="true" className="text-faint">/</span>}
          {i === crumbs.length - 1 ? <span className="font-medium text-ink" aria-current="page">{c.label}</span> : <Link href={c.href} className="hover:text-ink">{c.label}</Link>}
        </span>
      ))}
    </nav>
  )
}

function WorkspaceMenu({ pathname, initials }: { pathname: string; initials: string }) {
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
        aria-label="Workspace menu"
        title="Workspace: Switchboard, Activity, Credits, Settings"
        className={cn('grid size-[34px] place-items-center rounded-full bg-navy font-display text-[13px] font-bold text-white transition-shadow hover:shadow-[0_0_0_3px_#c7edff]', inWorkspace && 'shadow-[0_0_0_3px_#c7edff]')}
      >
        {initials}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-50 w-72 overflow-hidden rounded-[14px] border border-line bg-surface p-1.5 text-ink shadow-[0_12px_40px_rgba(10,58,113,0.14)] animate-fade-in">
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
      <header className="sticky top-0 z-30 border-b border-[#e7eff7] bg-white">
        <div className="mx-auto flex h-[71px] w-[90%] max-w-[1500px] items-center gap-4">
          <Link href="/prospects" aria-label="SwitchSignal home" className="shrink-0 rounded-md">
            <Logo />
          </Link>
          <nav aria-label="Main" className="mx-auto hidden items-center gap-2 lg:flex lg:max-xl:gap-0.5">
            {MAIN.map((it) => {
              const active = isActive(pathname, it.href)
              const Icon = it.icon
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn('inline-flex h-[38px] items-center gap-[7px] whitespace-nowrap rounded-[9px] px-4 text-[14px] font-bold transition-colors', active ? 'bg-[#e6f4ff] text-[#0c528d]' : 'text-ink hover:bg-[#f1f7fc]')}
                >
                  <Icon className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
                  {it.label}
                  {it.href === '/discover' && <span className="font-bold" aria-label={`${info.signals} signals`}>· {info.signals}</span>}
                </Link>
              )
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <button onClick={() => setSearchOpen(true)} className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-[#f1f7fc]" aria-label="Search (Ctrl or Command K)" title="Search · ⌘K">
              <Search className="size-[18px]" strokeWidth={1.8} />
            </button>
            <Link href="/settings#data-mode" title={info.modeReason} className="hidden h-9 shrink-0 items-center gap-2 whitespace-nowrap px-2 text-[13px] text-[#57575c] hover:text-ink sm:inline-flex">
              <span className={cn('size-[7px] rounded-full', info.mode === 'live' ? 'bg-electric' : 'bg-[#167eba]')} aria-hidden="true" />
              <span className="lg:max-xl:sr-only">{info.mode === 'live' ? 'Live research' : 'Captured demo'}</span>
            </Link>
            <button onClick={() => setResearchOpen(true)} aria-label="New research" title="New research" className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-navy px-3.5 text-[13.5px] font-bold text-white transition-colors hover:bg-navy-2">
              <Plus className="size-4" /> <span className="hidden xl:inline">New research</span>
            </button>
            <div className="hidden lg:block">
              <WorkspaceMenu pathname={pathname} initials={info.initials} />
            </div>
            <button onClick={() => setMobileOpen(true)} className="grid size-9 place-items-center rounded-full text-ink hover:bg-[#f1f7fc] lg:hidden" aria-label="Open menu">
              <Menu className="size-5" />
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-navy/30" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-x-0 top-0 rounded-b-[22px] bg-white px-5 pb-6 pt-4 text-ink shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between">
              <Logo />
              <button onClick={() => setMobileOpen(false)} className="grid size-10 place-items-center rounded-full hover:bg-[#f1f7fc]" aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <nav aria-label="Main" className="mt-5 grid gap-1">
              {[...MAIN, ...WORKSPACE].map((it) => (
                <Link key={it.href} href={it.href} aria-current={isActive(pathname, it.href) ? 'page' : undefined} className={cn('rounded-[12px] px-4 py-3 text-[17px] font-medium', isActive(pathname, it.href) ? 'bg-[#e6f4ff] text-[#0c528d]' : 'text-ink hover:bg-[#f1f7fc]')}>
                  {it.label}
                </Link>
              ))}
            </nav>
            <p className="mt-4 px-4 text-[13px] text-muted">
              {info.mode === 'live' ? 'Live research' : 'Captured demo'} · {info.balance.value.toLocaleString('en-US')} credits reported {info.balance.asOf}
            </p>
          </div>
        </div>
      )}

      <Breadcrumbs pathname={pathname} names={names} />
      <main className="mx-auto w-[90%] max-w-[1500px] py-5 sm:py-7">{children}</main>
      <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} items={search} />
      <NewResearchDialog open={researchOpen} onOpenChange={setResearchOpen} ctx={info.research} />
    </div>
  )
}

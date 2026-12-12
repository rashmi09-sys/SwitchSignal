'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import {
  Activity,
  ChevronsLeft,
  ChevronsRight,
  Coins,
  FlaskConical,
  LayoutGrid,
  Menu,
  Plus,
  Radar,
  Search,
  Send,
  Settings,
  Users,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Logo } from './logo'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/states'
import { CommandMenu, type SearchItem } from './command-menu'
import { NewResearchDialog, type ResearchContext } from './new-research'

export interface ShellInfo {
  mode: 'captured' | 'live'
  modeReason: string
  balance: { value: number; asOf: string }
  engineCommit: string | null
  research: ResearchContext
}

const NAV = [
  { group: 'Workspace', items: [
    { href: '/overview', label: 'Overview', icon: LayoutGrid },
    { href: '/discover', label: 'Discover', icon: Radar },
    { href: '/prospects', label: 'Prospects', icon: Users },
  ] },
  { group: 'Execution', items: [
    { href: '/proof-lab', label: 'Proof Lab', icon: FlaskConical },
    { href: '/outreach', label: 'Outreach', icon: Send },
  ] },
  { group: 'System', items: [
    { href: '/activity', label: 'Activity', icon: Activity },
    { href: '/credits', label: 'Credits', icon: Coins },
    { href: '/settings', label: 'Settings', icon: Settings },
  ] },
] as const

const TITLES: Record<string, string> = {
  overview: 'Overview', discover: 'Discover', prospects: 'Prospects', 'proof-lab': 'Proof Lab', outreach: 'Outreach', activity: 'Activity', credits: 'Credits', settings: 'Settings', preview: 'Proof preview',
}

function Breadcrumbs({ pathname, names }: { pathname: string; names: Record<string, string> }) {
  const parts = pathname.split('/').filter(Boolean)
  const crumbs = parts.map((p, i) => ({ href: '/' + parts.slice(0, i + 1).join('/'), label: TITLES[p] ?? names[decodeURIComponent(p)] ?? decodeURIComponent(p) }))
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
      <span className="hidden text-muted sm:inline">Olostep GTM</span>
      {crumbs.map((c, i) => (
        <span key={c.href} className="flex min-w-0 items-center gap-1.5">
          <span className={cn('text-faint', i === 0 && 'hidden sm:inline')} aria-hidden="true">/</span>
          {i === crumbs.length - 1 ? (
            <span className="truncate font-medium text-ink" aria-current="page">{c.label}</span>
          ) : (
            <Link href={c.href} className="truncate text-muted hover:text-ink">{c.label}</Link>
          )}
        </span>
      ))}
    </nav>
  )
}

export function AppShell({ info, search, names, children }: { info: ShellInfo; search: SearchItem[]; names: Record<string, string>; children: React.ReactNode }) {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [researchOpen, setResearchOpen] = useState(false)

  useEffect(() => {
    try {
      // Restoring a stored preference after hydration; the server cannot know it.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(window.localStorage.getItem('ss.sidebar') === 'collapsed')
    } catch {
      /* storage unavailable: keep the default */
    }
  }, [])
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

  function toggle() {
    setCollapsed((c) => {
      try {
        window.localStorage.setItem('ss.sidebar', c ? 'expanded' : 'collapsed')
      } catch {
        /* ignore */
      }
      return !c
    })
  }

  const sidebar = (isMobile: boolean) => {
    const small = collapsed && !isMobile
    return (
      <div className="flex h-full flex-col">
        <div className={cn('flex h-12 items-center border-b border-line', small ? 'justify-center px-2' : 'justify-between px-3.5')}>
          <Link href="/overview" aria-label="SwitchSignal overview" className="rounded-md">
            <Logo collapsed={small} />
          </Link>
          {isMobile && (
            <button onClick={() => setMobileOpen(false)} className="grid size-7 place-items-center rounded-md text-muted hover:bg-subtle" aria-label="Close menu">
              <X className="size-4" />
            </button>
          )}
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Main">
          {NAV.map((g) => (
            <div key={g.group} className="mb-4">
              {!small && <p className="mb-1 px-2 text-2xs font-medium uppercase tracking-[0.06em] text-faint">{g.group}</p>}
              <ul className="space-y-px">
                {g.items.map((it) => {
                  const active = pathname === it.href || pathname.startsWith(it.href + '/')
                  const Icon = it.icon
                  return (
                    <li key={it.href}>
                      <Link
                        href={it.href}
                        title={small ? it.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'group flex h-8 items-center gap-2.5 rounded-md text-[13px] transition-colors',
                          small ? 'justify-center px-0' : 'px-2',
                          active ? 'bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--color-line)]' : 'text-ink-2 hover:bg-sunken/70 hover:text-ink',
                        )}
                      >
                        <Icon className={cn('size-[15px] shrink-0', active ? 'text-accent' : 'text-muted group-hover:text-ink-2')} aria-hidden="true" />
                        {!small && it.label}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className={cn('border-t border-line', small ? 'px-2 py-3' : 'px-3.5 py-3')}>
          {small ? (
            <div className="flex justify-center" title={info.modeReason}>
              <span className={cn('size-2 rounded-full', info.mode === 'live' ? 'bg-ok' : 'bg-faint')} />
            </div>
          ) : (
            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className="text-faint">Olostep</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-ink-2">
                  <span className={cn('size-1.5 rounded-full', info.mode === 'live' ? 'bg-ok' : 'bg-faint')} aria-hidden="true" />
                  {info.mode === 'live' ? 'Live research enabled' : 'Captured demo, not connected'}
                </dd>
              </div>
              <div>
                <dt className="text-faint">Credits</dt>
                <dd className="mt-0.5 font-medium tabular text-ink-2">
                  {info.balance.value.toLocaleString('en-US')} <span className="font-normal text-faint">reported {info.balance.asOf}</span>
                </dd>
              </div>
              <div>
                <dt className="text-faint">Workspace</dt>
                <dd className="mt-0.5 text-ink-2">Olostep GTM · private</dd>
              </div>
            </dl>
          )}
          {!isMobile && (
            <button onClick={toggle} className={cn('mt-3 flex h-7 w-full items-center gap-2 rounded-md text-xs text-muted hover:bg-sunken/70 hover:text-ink', small ? 'justify-center' : 'px-2')} aria-label={small ? 'Expand sidebar' : 'Collapse sidebar'}>
              {small ? <ChevronsRight className="size-3.5" /> : <ChevronsLeft className="size-3.5" />}
              {!small && 'Collapse'}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh">
      <aside className={cn('sticky top-0 hidden h-dvh shrink-0 border-r border-line bg-canvas transition-[width] duration-200 lg:block', collapsed ? 'w-[60px]' : 'w-[232px]')}>{sidebar(false)}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/20" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[260px] border-r border-line bg-canvas shadow-xl animate-fade-in">{sidebar(true)}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-12 items-center gap-3 border-b border-line bg-canvas/90 px-3 backdrop-blur-sm sm:px-5">
          <button onClick={() => setMobileOpen(true)} className="grid size-8 place-items-center rounded-md text-ink-2 hover:bg-subtle lg:hidden" aria-label="Open menu">
            <Menu className="size-4" />
          </button>
          <Breadcrumbs pathname={pathname} names={names} />
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden h-8 w-56 items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-[13px] text-faint transition-colors hover:border-line-strong md:flex"
            >
              <Search className="size-3.5" aria-hidden="true" />
              Search
              <span className="ml-auto flex gap-0.5"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
            </button>
            <button onClick={() => setSearchOpen(true)} className="grid size-8 place-items-center rounded-md text-ink-2 hover:bg-subtle md:hidden" aria-label="Search">
              <Search className="size-4" />
            </button>
            <Link
              href="/settings#data-mode"
              title={info.modeReason}
              className={cn(
                'hidden h-7 items-center gap-1.5 rounded-md border px-2 text-xs font-medium sm:inline-flex',
                info.mode === 'live' ? 'border-ok-line bg-ok-soft text-ok' : 'border-line bg-subtle text-ink-2',
              )}
            >
              <span className={cn('size-1.5 rounded-full', info.mode === 'live' ? 'bg-ok' : 'bg-faint')} aria-hidden="true" />
              {info.mode === 'live' ? 'Live research' : 'Captured demo'}
            </Link>
            <Button variant="primary" size="md" onClick={() => setResearchOpen(true)}>
              <Plus className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">New Research</span>
            </Button>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-3 py-5 sm:px-6 sm:py-6">{children}</main>
      </div>
      <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} items={search} />
      <NewResearchDialog open={researchOpen} onOpenChange={setResearchOpen} ctx={info.research} />
    </div>
  )
}

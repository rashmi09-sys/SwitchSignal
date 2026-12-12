'use client'

import { Command } from 'cmdk'
import * as D from '@radix-ui/react-dialog'
import { useRouter } from 'next/navigation'
import { ArrowRight, Building2, FileSearch, FlaskConical, LayoutGrid, Radar } from 'lucide-react'

export interface SearchItem {
  id: string
  group: 'Pages' | 'Prospects' | 'Signals' | 'Proof runs'
  label: string
  hint?: string
  href: string
  keywords?: string[]
}

const ICONS = { Pages: LayoutGrid, Prospects: Building2, Signals: Radar, 'Proof runs': FlaskConical }

export function CommandMenu({ open, onOpenChange, items }: { open: boolean; onOpenChange: (o: boolean) => void; items: SearchItem[] }) {
  const router = useRouter()
  const groups = ['Pages', 'Prospects', 'Proof runs', 'Signals'] as const
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-ink/20" />
        <D.Content className="fixed left-1/2 top-[14vh] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-lg border border-line bg-surface shadow-[0_16px_56px_rgba(22,21,26,0.18)] outline-none animate-fade-in">
          <D.Title className="sr-only">Search SwitchSignal</D.Title>
          <D.Description className="sr-only">Search pages, prospects, proof runs and competitor signals</D.Description>
          <Command label="Search" className="flex flex-col">
            <div className="flex items-center gap-2 border-b border-line px-3">
              <FileSearch className="size-4 text-faint" aria-hidden="true" />
              <Command.Input autoFocus placeholder="Search prospects, signals, proof runs, pages…" className="h-11 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-faint" />
            </div>
            <Command.List className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5">
              <Command.Empty className="px-3 py-8 text-center text-[13px] text-muted">No matches in the captured data.</Command.Empty>
              {groups.map((g) => {
                const list = items.filter((i) => i.group === g)
                if (!list.length) return null
                const Icon = ICONS[g]
                return (
                  <Command.Group key={g} heading={g} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.06em] [&_[cmdk-group-heading]]:text-faint">
                    {list.map((i) => (
                      <Command.Item
                        key={i.id}
                        value={`${i.label} ${i.hint ?? ''} ${(i.keywords ?? []).join(' ')}`}
                        onSelect={() => {
                          onOpenChange(false)
                          router.push(i.href)
                        }}
                        className="group flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-[13px] text-ink-2 data-[selected=true]:bg-subtle data-[selected=true]:text-ink"
                      >
                        <Icon className="size-3.5 shrink-0 text-faint" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{i.label}</span>
                        {i.hint && <span className="max-w-[45%] shrink-0 truncate text-xs text-faint">{i.hint}</span>}
                        <ArrowRight className="size-3.5 shrink-0 text-faint opacity-0 group-data-[selected=true]:opacity-100" aria-hidden="true" />
                      </Command.Item>
                    ))}
                  </Command.Group>
                )
              })}
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

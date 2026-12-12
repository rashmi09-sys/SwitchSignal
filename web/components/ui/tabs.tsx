'use client'

import * as T from '@radix-ui/react-tabs'
import { cn } from '@/lib/utils'

export const Tabs = T.Root
export function TabsList({ className, children }: { className?: string; children: React.ReactNode }) {
  return <T.List className={cn('flex items-center gap-1 overflow-x-auto border-b border-line', className)}>{children}</T.List>
}
export function TabsTrigger({ value, children, count }: { value: string; children: React.ReactNode; count?: number }) {
  return (
    <T.Trigger
      value={value}
      className="relative -mb-px inline-flex h-9 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-2.5 text-[13px] font-medium text-muted transition-colors hover:text-ink data-[state=active]:border-ink data-[state=active]:text-ink"
    >
      {children}
      {count != null && <span className="rounded bg-subtle px-1 text-[11px] tabular text-muted">{count}</span>}
    </T.Trigger>
  )
}
export function TabsContent({ value, children, className }: { value: string; children: React.ReactNode; className?: string }) {
  return (
    <T.Content value={value} className={cn('animate-fade-in pt-4 outline-none', className)}>
      {children}
    </T.Content>
  )
}

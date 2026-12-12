'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function WorkspaceTabs({ tabs, initial }: { tabs: Array<{ value: string; label: string; count?: number; content: React.ReactNode }>; initial?: string }) {
  const router = useRouter()
  const params = useSearchParams()
  const value = params.get('tab') ?? initial ?? tabs[0]!.value
  return (
    <Tabs
      value={value}
      onValueChange={(v) => {
        const next = new URLSearchParams(params.toString())
        next.set('tab', v)
        router.replace(`?${next}`, { scroll: false })
      }}
    >
      <TabsList>
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value} count={t.count}>{t.label}</TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((t) => (
        <TabsContent key={t.value} value={t.value}>{t.content}</TabsContent>
      ))}
    </Tabs>
  )
}

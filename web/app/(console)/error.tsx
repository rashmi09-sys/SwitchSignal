'use client'

import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <div className="mx-auto grid size-9 place-items-center rounded-md border border-bad-line bg-bad-soft text-bad"><TriangleAlert className="size-4" /></div>
      <h1 className="mt-3 text-[15px] font-semibold text-ink">This screen could not load</h1>
      <p className="mt-1 text-[13px] text-muted">Nothing was spent and no data changed. {error.digest ? `Reference ${error.digest}.` : ''}</p>
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </div>
  )
}

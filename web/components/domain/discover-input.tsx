'use client'

import { useState } from 'react'
import { Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/states'

/** Seller input. Captured data exists for olostep.com only; other sellers need a live run. */
export function DiscoverInput({ mode }: { mode: 'captured' | 'live' }) {
  const [value, setValue] = useState('https://www.olostep.com')
  const [submitted, setSubmitted] = useState<string | null>(null)
  const host = (() => {
    try {
      return new URL(/^https?:/i.test(submitted ?? '') ? submitted! : `https://${submitted}`).hostname.replace(/^www\./, '')
    } catch {
      return null
    }
  })()
  return (
    <div className="space-y-2">
      <form
        className="flex max-w-xl items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setSubmitted(value)
        }}
      >
        <label htmlFor="seller" className="sr-only">Seller website</label>
        <input id="seller" value={value} onChange={(e) => setValue(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-3 text-[13px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/15" />
        <Button type="submit" variant="primary">Discover</Button>
      </form>
      {submitted && host && host !== 'olostep.com' && (
        <Notice tone="neutral" icon={Info} className="max-w-xl">
          Captured competitor data exists only for olostep.com. Discovering for {host} needs {mode === 'live' ? 'a live run, which is not wired to this screen yet' : 'live research, which is off in this workspace'}. Nothing was run.
        </Notice>
      )}
      {submitted && host === 'olostep.com' && <p className="text-xs text-muted">Showing the captured run for olostep.com below.</p>}
      {submitted && !host && <p className="text-xs text-bad">Enter a website address.</p>}
    </div>
  )
}

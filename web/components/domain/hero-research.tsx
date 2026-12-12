'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, Radar, Search, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { openNewResearch } from '@/components/shell/new-research'

export function HeroResearch() {
  const [value, setValue] = useState('')
  return (
    <div className="space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          openNewResearch(value)
        }}
        className="flex max-w-2xl items-center gap-2 rounded-lg border border-line-strong bg-surface p-1.5 pl-3 shadow-[0_1px_2px_rgba(22,21,26,0.04)] transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15"
      >
        <Search className="size-4 shrink-0 text-faint" aria-hidden="true" />
        <label htmlFor="hero-website" className="sr-only">Company website</label>
        <input
          id="hero-website"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Enter a company website, e.g. rezora.io"
          className="h-8 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-faint"
        />
        <Button type="submit" variant="primary">
          Research <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
      </form>
      <div className="grid max-w-2xl gap-2 sm:grid-cols-2">
        <Link href="/discover" className="group flex items-start gap-3 rounded-lg border border-line bg-surface p-3 transition-colors hover:border-line-strong">
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-accent-soft text-accent"><Radar className="size-3.5" aria-hidden="true" /></span>
          <span className="min-w-0">
            <span className="flex items-center gap-1 text-[13px] font-medium text-ink">A · Discover opportunities <ArrowRight className="size-3 text-faint transition-transform group-hover:translate-x-0.5" /></span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted">Find companies struggling with a competitor, from public evidence.</span>
          </span>
        </Link>
        <button onClick={() => openNewResearch('')} className="group flex items-start gap-3 rounded-lg border border-line bg-surface p-3 text-left transition-colors hover:border-line-strong">
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-subtle text-ink-2"><Search className="size-3.5" aria-hidden="true" /></span>
          <span className="min-w-0">
            <span className="flex items-center gap-1 text-[13px] font-medium text-ink">B · Research a prospect <ArrowRight className="size-3 text-faint transition-transform group-hover:translate-x-0.5" /></span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted">
              Enter a website, or <Link href="/prospects?import=1" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline"><Upload className="size-3" />import a CSV</Link>, to generate proof.
            </span>
          </span>
        </button>
      </div>
    </div>
  )
}

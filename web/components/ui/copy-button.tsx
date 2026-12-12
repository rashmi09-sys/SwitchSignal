'use client'

import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { Button } from './button'

export function CopyButton({ text, label = 'Copy', size = 'sm', variant = 'secondary', className }: { text: string; label?: string; size?: 'xs' | 'sm' | 'md'; variant?: 'secondary' | 'ghost'; className?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
    setTimeout(() => setState('idle'), 1600)
  }
  return (
    <Button size={size} variant={variant} onClick={copy} className={className} aria-live="polite">
      {state === 'copied' ? <Check className="size-3.5 text-ok" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy blocked by browser' : label}
    </Button>
  )
}

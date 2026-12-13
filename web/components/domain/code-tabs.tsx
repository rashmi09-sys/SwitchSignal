'use client'

import { useState } from 'react'
import { CopyButton } from '@/components/ui/copy-button'
import { cn } from '@/lib/utils'

export function CodeTabs({ curl, node }: { curl: string; node: string }) {
  const [tab, setTab] = useState<'curl' | 'node'>('curl')
  const code = tab === 'curl' ? curl : node
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-forest-dark">
      <div className="flex items-center justify-between border-b border-white/10 px-2">
        <div className="flex" role="tablist" aria-label="Code language">
          {(['curl', 'node'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn('-mb-px h-9 border-b-2 px-2.5 text-xs font-medium', tab === t ? 'border-lime text-white' : 'border-transparent text-white/55 hover:text-white/80')}>
              {t === 'curl' ? 'cURL' : 'Node.js'}
            </button>
          ))}
        </div>
        <CopyButton text={code} size="xs" variant="ghost" className="text-white/70 hover:bg-white/10 hover:text-white" />
      </div>
      <pre className="max-h-80 overflow-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-white/85"><code>{code}</code></pre>
    </div>
  )
}

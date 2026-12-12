'use client'

import { useState } from 'react'
import { Loader2, PlugZap } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function ConnectionCheck({ keyConfigured }: { keyConfigured: boolean }) {
  const [state, setState] = useState<{ busy: boolean; text: string | null; ok: boolean | null }>({ busy: false, text: null, ok: null })
  async function check() {
    setState({ busy: true, text: null, ok: null })
    try {
      const res = await fetch('/api/olostep/status', { cache: 'no-store' })
      const b = await res.json()
      if (!res.ok) setState({ busy: false, text: b.error ?? 'Not allowed', ok: false })
      else setState({ busy: false, ok: !!b.connected, text: b.connected ? `Connected. Balance ${Number(b.credits).toLocaleString('en-US')} credits (live, ${new Date(b.checkedAt).toLocaleTimeString()}).` : (b.error ?? 'Not connected') })
    } catch {
      setState({ busy: false, text: 'The server could not be reached.', ok: false })
    }
  }
  return (
    <div className="space-y-2">
      <Button onClick={check} disabled={state.busy || !keyConfigured} title={keyConfigured ? 'Uses GET /user/credits/info, which does not use credits' : 'Set OLOSTEP_API_KEY on the server first'}>
        {state.busy ? <Loader2 className="size-3.5 animate-spin" /> : <PlugZap className="size-3.5" />} Check connection
      </Button>
      {!keyConfigured && <p className="text-xs text-muted">Disabled: no Olostep key on the server.</p>}
      {state.text && <p className={state.ok ? 'text-xs text-ok' : 'text-xs text-bad'}>{state.text}</p>}
    </div>
  )
}

'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Globe, Lock, ShieldOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/sheet'
import { Notice } from '@/components/ui/states'

export function ShareControls({ token, status }: { token: string; status: 'draft' | 'approved' | 'revoked' }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [by, setBy] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function call(action: 'approve' | 'revoke') {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/proof/${token}/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(action === 'approve' ? { by, confirm } : {}) })
      const body = await res.json()
      if (!res.ok) setError(body.error ?? 'Not changed.')
      else {
        setOpen(false)
        router.refresh()
      }
    } catch {
      setError('The server could not be reached. Nothing changed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === 'draft' && (
        <Button size="sm" onClick={() => setOpen(true)}>
          <Globe className="size-3.5" /> Approve for sharing
        </Button>
      )}
      {status === 'approved' && (
        <Button size="sm" variant="danger" disabled={busy} onClick={() => call('revoke')}>
          <ShieldOff className="size-3.5" /> Revoke
        </Button>
      )}
      {status === 'revoked' && <span className="inline-flex items-center gap-1 text-xs text-white/70"><Lock className="size-3" /> Revoked pages cannot be re-approved. Build a new page.</span>}
      {error && !open && <span className="text-xs text-[#fca5a5]">{error}</span>}
      <Modal open={open} onOpenChange={setOpen} title="Approve this proof page" description="Approving makes the page and its data downloads reachable by anyone who has the link. It does not send anything to anyone.">
        <div className="space-y-3">
          <div>
            <label htmlFor="approver" className="text-xs font-medium text-ink-2">Your name</label>
            <input id="approver" value={by} onChange={(e) => setBy(e.target.value)} className="mt-1 h-8 w-full rounded-md border border-line-strong px-2.5 text-[13px] outline-none focus:border-accent" />
          </div>
          <label className="flex items-start gap-2 text-[13px] text-ink-2">
            <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5 accent-[#06142f]" />
            I have reviewed the page, including the illustrative-example notice, and want it reachable by link.
          </label>
          {error && <Notice tone="bad">{error}</Notice>}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!by.trim() || !confirm || busy} onClick={() => call('approve')}>Approve</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

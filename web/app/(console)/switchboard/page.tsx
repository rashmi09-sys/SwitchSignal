import type { Metadata } from 'next'
import { snapshot } from '@/lib/snapshot'
import { benchmarkEntries, latestEntries } from '@/lib/data'
import { buildBoard } from '@/lib/board'
import { Switchboard } from '@/components/switchboard/switchboard'

export const metadata: Metadata = { title: 'Switchboard' }

export default function SwitchboardPage() {
  const latest = buildBoard('latest', 'Latest result per company', latestEntries())
  const boards = [latest, buildBoard('benchmark', 'Original benchmark', benchmarkEntries(), latest)]
  return (
    <div className="space-y-4">
      <Switchboard boards={boards} />
      <p className="text-[13px] leading-relaxed text-muted">
        {snapshot.disclosure.replace('Captured demo: ', 'Saved Olostep captures: ')} The Goodhart Group is an illustrative example: no relationship with Rezora IO is known or implied, and no one was contacted.
      </p>
    </div>
  )
}

'use client'

import { track } from '@/lib/analytics'
import { goHref, type OlostepDestination, type Placement } from '@/lib/olostep-links'

/** An outbound Olostep link that records which placement was clicked. A signup click is not a signup. */
export function OlostepLink({ to, from, className, children, testId }: { to: OlostepDestination; from: Placement; className?: string; children: React.ReactNode; testId?: string }) {
  return (
    <a
      href={goHref(to, from)}
      target="_blank"
      rel="noopener"
      className={className}
      data-testid={testId}
      data-olostep-placement={from}
      onClick={() => (to === 'signup' ? track('Olostep signup clicked', { placement: from }) : track('Olostep website clicked', { placement: from, destination: to }))}
    >
      {children}
    </a>
  )
}

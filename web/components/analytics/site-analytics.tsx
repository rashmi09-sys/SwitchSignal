'use client'

import { useEffect } from 'react'
import { Analytics } from '@vercel/analytics/next'
import { beforeSend, classifySource, track } from '@/lib/analytics'

/** Vercel Web Analytics plus one "Visit source" event per browser session (LinkedIn, X, community, direct…). */
export function SiteAnalytics() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem('ss-visit')) return
      sessionStorage.setItem('ss-visit', '1')
    } catch {
      return
    }
    track('Visit source', { source: classifySource(window.location.search, document.referrer) })
  }, [])
  return <Analytics beforeSend={beforeSend} />
}

/** Fires one event when a page is opened. */
export function TrackOnMount({ event, props }: { event: 'Outreach generated' | 'Demo started'; props?: Record<string, string> }) {
  useEffect(() => {
    track(event, props)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

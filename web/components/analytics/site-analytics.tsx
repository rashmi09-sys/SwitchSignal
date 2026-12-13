'use client'

import { useEffect } from 'react'
import { Analytics } from '@vercel/analytics/next'
import { beforeSend, classifySource, track } from '@/lib/analytics'

/** Vercel Web Analytics plus one "Visit source" event per browser session (LinkedIn, X, community, direct…). */
export function SiteAnalytics({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return
    try {
      if (sessionStorage.getItem('ss-visit')) return
      sessionStorage.setItem('ss-visit', '1')
    } catch {
      return
    }
    const source = classifySource(window.location.search, document.referrer)
    // The Vercel script loads after hydration; an event sent before it exists is dropped, so wait for it.
    let tries = 0
    const t = window.setInterval(() => {
      if (typeof (window as { va?: unknown }).va === 'function' || ++tries > 50) {
        window.clearInterval(t)
        track('Visit source', { source })
      }
    }, 200)
    return () => window.clearInterval(t)
  }, [enabled])
  return enabled ? <Analytics beforeSend={beforeSend} /> : null
}

/** Fires one event when a page is opened. */
export function TrackOnMount({ event, props }: { event: 'Outreach generated' | 'Demo started'; props?: Record<string, string> }) {
  useEffect(() => {
    track(event, props)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

'use client'
// Acquisition analytics through Vercel Web Analytics (cookie-free, no raw IPs kept by us).
// Events carry only fixed, non-personal labels: never an API key, a website typed by a visitor, a
// search text or anything that identifies a person. Outbound clicks are counted as clicks, not signups:
// actual Olostep signups can only come from Olostep's own referral reporting.

import { track as vaTrack, type BeforeSendEvent } from '@vercel/analytics'

export type AnalyticsEvent =
  | 'Visit source'
  | 'Demo started'
  | 'ICP submitted'
  | 'Live search completed'
  | 'Research completed'
  | 'Proof verified'
  | 'Outreach generated'
  | 'Olostep signup clicked'
  | 'Olostep website clicked'
  | 'Connect Olostep clicked'
  | 'Personal key connected'
  | 'First personal-key research'

type Props = Record<string, string | number | boolean | null>

const PROD_HOST = 'switchsignal.vercel.app'
const OPT_OUT = 'ss-analytics-off'

/** Only the production site counts, and never a browser marked as the owner's (visit /?internal=1 once). */
export function analyticsOn(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const q = new URLSearchParams(window.location.search).get('internal')
    if (q === '1') localStorage.setItem(OPT_OUT, '1')
    if (q === '0') localStorage.removeItem(OPT_OUT)
    if (localStorage.getItem(OPT_OUT) === '1') return false
  } catch {
    /* storage blocked: still count, no identifier is stored either way */
  }
  if (window.location.hostname !== PROD_HOST) return false
  return !/bot|crawl|spider|headless|lighthouse|preview/i.test(navigator.userAgent)
}

/** Strips query strings and fragments from tracked URLs so nothing typed by a visitor is recorded. */
export function beforeSend(e: BeforeSendEvent): BeforeSendEvent | null {
  if (!analyticsOn()) return null
  try {
    const u = new URL(e.url)
    const keep = new URLSearchParams()
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) {
      const v = u.searchParams.get(k)
      if (v) keep.set(k, v.slice(0, 60))
    }
    u.search = keep.toString()
    u.hash = ''
    return { ...e, url: u.toString() }
  } catch {
    return e
  }
}

export function track(name: AnalyticsEvent, props?: Props) {
  if (!analyticsOn()) return
  const send = () => {
    try {
      vaTrack(name, props)
    } catch {
      /* analytics must never break the product */
    }
  }
  // Vercel's script loads after hydration; an event sent before it exists is silently dropped.
  if (typeof (window as { va?: unknown }).va === 'function') return send()
  let tries = 0
  const t = window.setInterval(() => {
    if (typeof (window as { va?: unknown }).va === 'function' || ++tries > 50) {
      window.clearInterval(t)
      send()
    }
  }, 200)
}

/** Once per browser, ever (a local flag, not an identifier sent anywhere). */
export function trackOnce(name: AnalyticsEvent, flag: string, props?: Props) {
  try {
    if (localStorage.getItem(flag)) return
    localStorage.setItem(flag, '1')
  } catch {
    /* fall through: counting twice beats crashing */
  }
  track(name, props)
}

/** linkedin | x | community | search | direct | other, from UTM tags or the referring site's host only. */
export function classifySource(search: string, referrer: string): string {
  const utm = new URLSearchParams(search).get('utm_source')?.toLowerCase().trim()
  if (utm) {
    if (/linkedin|lnkd/.test(utm)) return 'linkedin'
    if (/^(x|twitter|t\.co)$/.test(utm)) return 'x'
    if (/community|discord|slack|whatsapp|telegram|group|devweekends|reddit|hn/.test(utm)) return 'community'
    return utm.replace(/[^a-z0-9_-]/g, '').slice(0, 30) || 'other'
  }
  let host = ''
  try {
    host = referrer ? new URL(referrer).hostname.replace(/^www\./, '') : ''
  } catch {
    host = ''
  }
  if (!host || host === PROD_HOST) return 'direct'
  if (/linkedin\.com|lnkd\.in/.test(host)) return 'linkedin'
  if (/^(x\.com|twitter\.com|t\.co)$/.test(host)) return 'x'
  if (/discord|slack|whatsapp|telegram|reddit|facebook|news\.ycombinator|luma/.test(host)) return 'community'
  if (/google\.|bing\.|duckduckgo|yahoo\./.test(host)) return 'search'
  return 'other'
}

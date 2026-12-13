// Every outbound Olostep link goes through /go/olostep?to=…&from=…, so destinations, UTM tags and the
// configurable referral URL live in one place, and each placement can be counted on its own.

export const OLOSTEP_DESTINATIONS = {
  website: 'https://www.olostep.com/',
  docs: 'https://docs.olostep.com/',
  signup: 'https://www.olostep.com/auth/',
  dashboard: 'https://www.olostep.com/dashboard/',
} as const
export type OlostepDestination = keyof typeof OLOSTEP_DESTINATIONS

/** Where on SwitchSignal the click happened. Fixed labels only. */
export const PLACEMENTS = [
  'home-powered-by',
  'home-footer-docs',
  'new-research-signup',
  'api-key',
  'credit-limit',
  'proof-lab',
  'proof-header',
  'proof-run-yourself',
  'prospects-footer',
] as const
export type Placement = (typeof PLACEMENTS)[number]

export const isDestination = (v: string | null): v is OlostepDestination => !!v && v in OLOSTEP_DESTINATIONS
export const isPlacement = (v: string | null): v is Placement => !!v && (PLACEMENTS as readonly string[]).includes(v)

/**
 * The final URL. Signup uses OLOSTEP_REFERRAL_URL unchanged when one is set (an attributed link from
 * Olostep); every other link, and signup until then, carries SwitchSignal UTM tags with the placement.
 */
export function olostepUrl(to: OlostepDestination, from: Placement | 'unknown', referral?: string | null): string {
  const ref = referral?.trim()
  if (to === 'signup' && ref && /^https:\/\/([a-z0-9-]+\.)*olostep\.com\//i.test(ref)) return ref
  const u = new URL(OLOSTEP_DESTINATIONS[to])
  u.searchParams.set('utm_source', 'switchsignal')
  u.searchParams.set('utm_medium', 'referral')
  u.searchParams.set('utm_campaign', 'agents_at_work')
  u.searchParams.set('utm_content', from)
  return u.toString()
}

export const goHref = (to: OlostepDestination, from: Placement) => `/go/olostep?to=${to}&from=${from}`

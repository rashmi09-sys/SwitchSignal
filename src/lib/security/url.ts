import { isIP } from 'node:net'

/** Known parser test storefronts. They may be used to develop parsers, never as prospects. */
export const TEST_FIXTURE_HOSTS = ['books.toscrape.com', 'toscrape.com', 'webscraper.io', 'scrapethissite.com', 'example.com', 'example.org']

export function isTestFixtureHost(host: string): boolean {
  const h = host.toLowerCase()
  return TEST_FIXTURE_HOSTS.some((t) => h === t || h.endsWith('.' + t))
}

export type UrlCheck = { ok: true; url: URL } | { ok: false; reason: string }

/**
 * Validate a user-supplied website. Only public http(s) hosts on default ports,
 * no credentials, no IP literals, no internal hostnames.
 */
export function checkPublicUrl(input: string): UrlCheck {
  let raw = input.trim()
  if (!raw) return { ok: false, reason: 'Empty URL' }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = 'https://' + raw
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { ok: false, reason: 'Not a valid URL' }
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, reason: `Unsupported protocol ${url.protocol}` }
  if (url.username || url.password) return { ok: false, reason: 'URLs with embedded credentials are not allowed' }
  if (url.port && url.port !== '80' && url.port !== '443') return { ok: false, reason: 'Non-standard ports are not allowed' }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (isIP(host)) return { ok: false, reason: 'IP addresses are not allowed. Use a public domain name.' }
  if (!host.includes('.') || /(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/.test(host)) {
    return { ok: false, reason: 'Internal or non-public hostnames are not allowed' }
  }
  url.hash = ''
  return { ok: true, url }
}

/** Registrable-ish domain key for de-duplication: lowercase host without leading www. */
export function domainKey(input: string): string | null {
  const c = checkPublicUrl(input)
  return c.ok ? c.url.hostname.toLowerCase().replace(/^www\./, '') : null
}

export function sameSite(a: string, b: string): boolean {
  try {
    const ha = new URL(a).hostname.replace(/^www\./, '')
    const hb = new URL(b).hostname.replace(/^www\./, '')
    return ha === hb || ha.endsWith('.' + hb) || hb.endsWith('.' + ha)
  } catch {
    return false
  }
}

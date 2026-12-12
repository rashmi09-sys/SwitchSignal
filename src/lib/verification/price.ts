// Ported from legacy/checks.mjs price() and extended.
// Amounts keep the displayed currency marker. Never infer a country or currency code from a symbol.

/** Mojibake seen when UTF-8 £ / € is decoded as Latin-1 or Windows-1252. */
const GARBLED: Array<[RegExp, string]> = [
  [/^Â£/, '£'],
  [/^â‚¬/, '€'],
  [/^Â€/, '€'],
]

export interface ParsedPrice {
  amount: number
  currency: string
  /** The display string after the encoding repair, if one was applied. */
  normalized: string
}

const PREFIX = /^(US\$|C\$|A\$|[£€$¥₹]|USD|EUR|GBP|INR|CAD|AUD)\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/
const SUFFIX = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s?(USD|EUR|GBP|INR|CAD|AUD)$/

export function parsePrice(raw: unknown): ParsedPrice | null {
  if (typeof raw !== 'string') return null
  let s = raw.trim().replace(/ /g, ' ')
  for (const [re, fix] of GARBLED) s = s.replace(re, fix)
  // Ranges, "from", and multiple prices are ambiguous and rejected.
  if (/[–—-]\s*[£€$¥₹\d]|\bfrom\b|\bto\b/i.test(s)) return null
  let currency: string, whole: string, frac: string | undefined
  const p = PREFIX.exec(s)
  if (p) {
    currency = p[1]!
    whole = p[2]!
    frac = p[3]
  } else {
    const q = SUFFIX.exec(s)
    if (!q) return null
    whole = q[1]!
    frac = q[2]
    currency = q[3]!
  }
  const cents = Number(whole.replaceAll(',', '') + (frac ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents <= 0) return null
  return { amount: cents / 100, currency, normalized: s }
}

/** Find every price-looking token in free text. Used to detect ambiguous cards. */
export function priceTokens(text: string): string[] {
  const re = /(?:Â£|â‚¬|US\$|C\$|A\$|[£€$¥₹])\s?\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:USD|EUR|GBP|INR|CAD|AUD)\b/g
  return text.match(re) ?? []
}

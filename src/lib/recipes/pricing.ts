import * as cheerio from 'cheerio'
import type { AnyNode, Element } from 'domhandler'
import type { PriceRow, RowIssue, SourceCapture } from '../../types/index.ts'
import { parsePrice, priceTokens } from '../verification/price.ts'
import { textOf } from './dom.ts'
import { scrapeCapture, isFatal } from './capture.ts'
import { MAX_ROWS, commonChecks, statusFor, validCapture, type Recipe } from './types.ts'

type $T = cheerio.CheerioAPI

const CARD_HINT = /product|card|item|pod|thumbnail|tile|listing|grid-cell/i

function ownText(_$: $T, el: AnyNode): string {
  return textOf(el)
}

/** Product name for a card: full title attribute first, then headings, then link text. */
function cardTitle($: $T, el: Element): { title: string | null; href: string | null } {
  const titled = $(el).find('a[title]').first()
  if (titled.length && titled.attr('title')?.trim()) return { title: titled.attr('title')!.trim(), href: titled.attr('href') ?? null }
  const h = $(el).find('h1,h2,h3,h4,[itemprop="name"]').first()
  if (h.length && ownText($, h[0]!)) {
    const a = h.is('a') ? h : h.find('a').first()
    return { title: ownText($, h[0]!), href: a.attr('href') ?? null }
  }
  const a = $(el).find('a').filter((_, x) => ownText($, x).length > 2 && priceTokens(ownText($, x)).length === 0).first()
  return a.length ? { title: ownText($, a[0]!), href: a.attr('href') ?? null } : { title: null, href: null }
}

/** Minimal DOM elements that look like product cards: one price, one title, no qualifying child. */
export function findCards($: $T): Element[] {
  const qualifies = (el: Element) => {
    const text = ownText($, el)
    if (text.length > 1200) return false
    const prices = priceTokens(text)
    return prices.length === 1 && cardTitle($, el).title !== null
  }
  const candidates = $('article, li, div, section').toArray().filter((el) => {
    const cls = ($(el).attr('class') ?? '') + ' ' + ($(el).attr('itemtype') ?? '')
    return (el.tagName === 'article' || CARD_HINT.test(cls)) && qualifies(el)
  })
  const set = new Set(candidates)
  return candidates.filter((el) => !$(el).find('*').toArray().some((d) => set.has(d as Element)))
}

function resolve(href: string | null, base: string): string | null {
  if (!href) return null
  try {
    return new URL(href, base).toString()
  } catch {
    return null
  }
}

export function extractPricing(captures: SourceCapture[]): PriceRow[] {
  const rows: PriceRow[] = []
  for (const c of captures) {
    if (!validCapture(c) || !c.html) continue
    const $ = cheerio.load(c.html)
    for (const el of findCards($)) {
      const { title, href } = cardTitle($, el)
      const raw = priceTokens(ownText($, el))[0]!
      const parsed = parsePrice(raw)
      if (!title || !parsed) continue
      const avail = /\b(in stock|out of stock|sold out|available|unavailable|pre-?order)\b/i.exec(ownText($, el))
      rows.push({
        product: title,
        displayedPrice: raw,
        amount: parsed.amount,
        currency: parsed.currency,
        availability: avail ? avail[1]! : null,
        productUrl: resolve(href, c.url),
        sourceUrl: c.url,
        extractedAt: c.capturedAt,
      })
    }
  }
  return rows
}

/**
 * Re-locates each row on its source page by product name, independently of how the row was produced.
 * Exactly one card must match, and that card must show exactly one price equal to the row's price.
 */
export function verifyPricing(candidates: PriceRow[], captures: SourceCapture[]) {
  const kept: PriceRow[] = []
  const dropped: RowIssue[] = []
  const seen = new Set<string>()
  const doms = new Map<string, $T>()
  candidates.forEach((r, i) => {
    const c = captures.find((x) => x.url === r.sourceUrl)
    const fail = (check: string, detail: string) => dropped.push({ row: i, check, detail })
    if (!validCapture(c) || !c.html) return fail('source', 'No timestamped source page for this row')
    if (!r.product?.trim() || /NOT_FOUND/i.test(r.product)) return fail('missing_field', 'Product name is empty')
    const key = r.sourceUrl + '\u0000' + r.product.trim().toLowerCase()
    if (seen.has(key)) return fail('duplicate', `Duplicate product "${r.product}"`)
    seen.add(key)
    const parsed = parsePrice(r.displayedPrice)
    if (!parsed) return fail('price_format', `Unsupported or ambiguous price "${r.displayedPrice}"`)
    if (parsed.amount !== r.amount || parsed.currency !== r.currency) return fail('price_normalization', `Price fields disagree with "${r.displayedPrice}"`)
    if (!doms.has(c.url)) doms.set(c.url, cheerio.load(c.html))
    const $ = doms.get(c.url)!
    const matches = findCards($).filter((el) => cardTitle($, el).title === r.product)
    if (matches.length === 0) return fail('card_missing', `No card on the page carries the product "${r.product}"`)
    if (matches.length > 1) return fail('card_ambiguous', `${matches.length} cards carry the product "${r.product}"`)
    const shown = priceTokens(ownText($, matches[0]!))
    if (shown.length !== 1 || shown[0] !== r.displayedPrice) return fail('price_association', `The card for "${r.product}" shows ${shown.join(', ') || 'no price'}, not ${r.displayedPrice}`)
    kept.push(r)
  })
  const final = kept.slice(0, MAX_ROWS)
  const reachable = captures.some(validCapture)
  const status = statusFor(final.length, candidates.length, reachable)
  const checks = [
    ...commonChecks(captures, final.length, candidates.length),
    { id: 'price_association', passed: !dropped.some((d) => d.check.startsWith('price') || d.check.startsWith('card')), detail: 'Each price re-located in exactly one product card on the source page' },
    { id: 'snapshot_only', passed: true, detail: 'Single capture. This shows prices at one moment and says nothing about changes over time.' },
  ]
  const summary =
    status === 'VERIFIED'
      ? `${final.length} products with prices bound to their own product cards`
      : status === 'INSUFFICIENT_EVIDENCE'
        ? 'No product cards with a single unambiguous price were found on the page'
        : `${final.length} verified products of ${candidates.length} extracted`
  return { status, rows: final, dropped, checks, summary }
}

export const pricingRecipe: Recipe<PriceRow> = {
  id: 'pricing',
  label: 'Product pricing snapshot',
  audience: 'E-commerce intelligence, market research and competitor pricing products',
  sampleWork: 'a dated pricing snapshot with each price tied to its product card and source page',
  columns: ['product', 'displayedPrice', 'amount', 'currency', 'availability', 'productUrl', 'sourceUrl', 'extractedAt'],
  async collect({ client, prospectId, targets, now }) {
    const requests: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }> = []
    const captures: SourceCapture[] = []
    const notes: string[] = []
    for (const url of targets.slice(0, 2)) {
      try {
        captures.push(await scrapeCapture(client, url, ['html', 'markdown'], prospectId, now, requests))
      } catch (e) {
        if (isFatal(e)) throw e
        notes.push(`Could not capture ${url}: ${(e as Error).message}`)
      }
    }
    return { captures, requests, notes }
  },
  extract: extractPricing,
  verify: verifyPricing,
}

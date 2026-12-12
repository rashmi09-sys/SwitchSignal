import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Fetcher } from './client.ts'

/**
 * Serves saved Olostep responses keyed by the scraped or mapped URL, so the pipeline runs offline.
 * Each fixture file: { "label": "synthetic" | "captured", "endpoint": "scrapes" | "maps", "url": "...", "response": {...} }
 * Unknown URLs return 404 so missing fixtures are loud, not silently empty.
 */
export interface ReplayFixture {
  label: 'synthetic' | 'captured'
  endpoint: 'scrapes' | 'maps'
  url: string
  response: unknown
}

export function loadFixtures(dir: string): ReplayFixture[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as ReplayFixture)
}

export function replayFetcher(fixtures: ReplayFixture[]): Fetcher {
  return async (url, init) => {
    const endpoint = new URL(url).pathname.split('/').filter(Boolean)[1]
    const body = init.body ? (JSON.parse(String(init.body)) as { url_to_scrape?: string; url?: string }) : {}
    const target = body.url_to_scrape ?? body.url
    const hit = fixtures.find((f) => f.endpoint === endpoint && f.url === target)
    if (!hit) return new Response(JSON.stringify({ error: { code: 'fixture_missing' } }), { status: 404 })
    return new Response(JSON.stringify(hit.response), { status: 200, headers: { 'content-type': 'application/json' } })
  }
}

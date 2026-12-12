/**
 * The Mode A competitor searches used on 2026-12-12 (Phase 2B). Open issues, most recently updated first.
 * Kept in code so a run is reproducible and the frontend can show exactly what was searched.
 */
export const MODE_A_SEARCHES: Array<{ repo: string; query: string }> = [
  { repo: 'firecrawl/firecrawl', query: 'alternative' },
  { repo: 'firecrawl/firecrawl', query: 'credits' },
  { repo: 'firecrawl/firecrawl', query: 'blocked' },
  { repo: 'firecrawl/firecrawl-mcp-server', query: '' },
  { repo: 'unclecode/crawl4ai', query: 'blocked' },
  { repo: 'unclecode/crawl4ai', query: 'empty' },
  { repo: 'apify/crawlee', query: 'blocked' },
  { repo: 'tavily-ai/tavily-python', query: '' },
  { repo: 'tavily-ai/tavily-mcp', query: '' },
  { repo: 'exa-labs/exa-py', query: '' },
  { repo: 'exa-labs/exa-mcp-server', query: '' },
  { repo: 'jina-ai/reader', query: '' },
]

/**
 * Issues read in full during manual triage that the screening rules skip. They were paid for, so they are
 * examined and labelled "manual" in every record. They do not change the rules.
 */
export const MODE_A_MANUAL_EXTRAS: string[] = [
  'https://github.com/jina-ai/reader/issues/1278',
  'https://github.com/firecrawl/firecrawl/issues/5468',
  'https://github.com/firecrawl/firecrawl/issues/5963',
  'https://github.com/firecrawl/firecrawl-mcp-server/issues/815',
  'https://github.com/firecrawl/firecrawl-mcp-server/issues/548',
  'https://github.com/unclecode/crawl4ai/issues/2628',
]

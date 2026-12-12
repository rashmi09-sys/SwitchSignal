# Status (updated 2026-12-12, 14:00 IST)

Labels: **Live verified** · **Offline tested** (synthetic or captured fixtures, mocked transport) · **Implemented, unverified** · **Partial** · **Blocked** · **Not started**

Mocked tests show the code behaves as designed. They do not show that the live Olostep API behaves the same way. "Captured" fixtures are real Olostep responses saved and trimmed; parsing them is real evidence for the parsers, not for the HTTP client.

| Feature | Status | Notes |
|---|---|---|
| Olostep client (GET/POST, timeouts, bounded retries, 402 halt, 429 backoff, schema validation, cache) | Offline tested | The workspace network blocks api.olostep.com, so no REST call has been made from this code yet. Live captures came through the Olostep MCP tool. |
| Credit reservation (reserve, execute, settle), charge outcomes, budgets | Offline tested | Fixes the concurrent overspend found in review: with a budget of 1, two simultaneous calls now send one. Ambiguous POSTs stay counted. |
| Jobs recipe: Greenhouse | **Live verified (parser)** | Parsed the live Anthropic board: titles, locations, links, department heading; strips the "New" badge and leading spaces; "Remote-Friendly" kept as stated. |
| Jobs recipe: Lever | Partial | Live board (Spotify) had no open roles, so the row structure is still unconfirmed. Empty board handled as insufficient evidence. |
| Pricing recipe | **Live verified (parser)** | All 20 cards on the live Books to Scrape page extract and verify. Product link and availability are now checked against the same card (regression for the review finding). Real e-commerce sites are untested. |
| Knowledge recipe | Offline tested | Needs a live map + scrape on a real docs site. Title, category and content now checked against the page too. |
| Outreach | Offline tested | Rebuilt as constrained generation: sentences come only from a verified-fact library, LLM picks ids only. The fabricated "your entire team has already approved the migration" draft is rejected. |
| Verification engine, qualification, ranking, proof page contract, CSV queue | Offline tested | |
| LLM providers | Implemented, unverified | No model credentials |
| Mode A: GitHub signals | Partial | Classification and honest labels done. Fetching issues not started. |
| Batch orchestration | Partial | Client methods done; queue still runs one company at a time. |
| Supabase storage | Partial | Schema written, adapter not started. |
| YC directory as prospect source | **Blocked** | Live capture shows "Browse 0 of the top artificial intelligence startups": the list renders with JavaScript. Options below. |
| Frontend | Not started | |

## Live Olostep requests so far

| Time (IST) | Request | Result | Estimated | Actual |
|---|---|---|---|---|
| ~12:45 | scrape `jobs.lever.co/spotify` (markdown) | 200, no open roles | 1 | 1 |
| 13:41 | scrape `job-boards.greenhouse.io/anthropic` (html) | 200, "718 jobs" with ~50 rendered | 1 | 1 |
| 13:41 | scrape `books.toscrape.com` (html) | 200, 20 product cards | 1 | 1 |
| 13:41 | scrape YC AI directory (markdown) | 200, no companies rendered | 1 | 1 |

Actual comes from the Olostep dashboard: 4,989 before, 4,985 after. The MCP tool does not return `credits_consumed`, so per-request actuals are inferred from the total (4 requests, 4 credits).

## YC directory: options (each needs approval to test, about 1 credit)

1. Scrape again with `wait_before_scraping` (a few seconds) so the JavaScript list renders, then count company links.
2. Use Olostep `actions` to scroll, since the list loads more companies as you scroll.
3. Choose a different public, server-rendered source and document it the same way.

## Next integration steps

1. Allow `api.olostep.com` in this workspace's network settings, or run locally with a key, so the REST client gets one live call.
2. One live knowledge run on a real docs site (about 7 credits).
3. Pick the prospect source (YC with rendering, or another).
4. A 5-company live queue before any 50-company run.

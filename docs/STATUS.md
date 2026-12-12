# Phase 1 status (2026-12-12)

Labels: **Live verified** · **Offline tested** (synthetic or captured fixtures, mocked transport) · **Implemented, unverified** · **Partial** · **Blocked** · **Not started**

Mocked tests show the code behaves as designed. They do not show that the live Olostep API or real websites behave the same way.

| Feature | Status | Notes |
|---|---|---|
| Olostep client (GET/POST, timeouts, bounded retries, 402 halt, 429 backoff, schema validation, cache) | Offline tested | Request and response shapes from the docs. The workspace network blocks api.olostep.com, so no live REST call yet. |
| Credit ledger, estimates, per-run and per-prospect budgets | Offline tested | Map, batch-poll and retrieve costs are undocumented; estimates are assumptions until live runs report `credits_consumed`. |
| Pricing recipe | Offline tested | Synthetic product cards. Card detection is generic and needs live pages to confirm. |
| Jobs recipe | Offline tested, one live capture | Greenhouse and Lever HTML structures are assumed from their public boards. The one live capture (Spotify on Lever) had no open roles and is handled as insufficient evidence. |
| Knowledge recipe | Offline tested | Synthetic docs sites. Needs a live map + scrape on a real docs site. |
| Verification engine (row checks, drops, statuses) | Offline tested | |
| Homepage research and recipe selection | Offline tested | Deterministic keyword rules. Optional LLM selection implemented, unverified. |
| Qualification, rejection reasons, state machine | Offline tested | |
| Ranking with explanations | Offline tested | Heuristics, not probabilities |
| Outreach drafts and fabrication checker | Offline tested | Templates. LLM drafts implemented, unverified, and fall back to templates when they fail checks. |
| Proof page contract (token, approve, revoke, exports, reproducible code) | Offline tested | Backend only, no frontend yet |
| CSV import, resumable queue, metrics | Offline tested | Duplicate counts are reported at import but not yet persisted into `queueMetrics` |
| Mode A: GitHub signal classification and complaint-test labels | Partial | Classification and honest labels done. Fetching issues through Olostep and re-running cases not started. |
| Batch orchestration for large queues | Partial | Client methods done. The queue still processes companies one at a time with single scrapes. |
| LLM providers (Anthropic, OpenAI-compatible) | Implemented, unverified | No model credentials during Phase 1 |
| Supabase storage | Partial | Schema written (`supabase/migrations/001_init.sql`). Adapter not started; FileStore used. |
| YC directory as a prospect source | Blocked | The live probe was not run (needs approval). It must be shown to list 50 companies before relying on it. |
| Next.js frontend | Not started | Out of scope for Phase 1 by design |

## Live runs so far

| When | What | Result | Credits |
|---|---|---|---|
| 2026-12-12 ~12:45 IST | Olostep MCP scrape of `https://jobs.lever.co/spotify` (markdown) | 200. "No job postings currently open." Saved as `tests/fixtures/captured/lever-spotify-2026-12-12.json` | Not reported by the tool. Expected about 1. |

Three other probes (Books to Scrape, Web Scraper laptops, Anthropic on Greenhouse) were blocked before running, pending the team's approval to spend credits.

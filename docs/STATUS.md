# Status (updated 2026-12-12, ~14:35 IST)

Labels: **Live-captured** (real page fetched through the Olostep connected tool, saved, parsed by our code) · **Offline tested** · **Implemented, unverified** · **Partial** · **Blocked** · **Not started**

Important distinction: every live result below came through the **Olostep MCP connected tool**. Our own REST client (`src/lib/olostep/client.ts`) has still **never made a live call**, because this workspace's network blocks `api.olostep.com`. The parsers, verification, qualification and Mode A logic have run on real Olostep responses; the HTTP layer has only run against mocks and replays.

| Feature | Status | Evidence |
|---|---|---|
| Knowledge recipe | **Live-captured** | Map of ai-sdk.dev/docs → our selector picked 5 pages → 5/5 records verified, shared navigation filtered out |
| Jobs: Greenhouse | **Live-captured** | Anthropic board: 7/7 sample rows verified ("New" badge stripped, department from heading) |
| Jobs: Lever | **Live-captured** | Palantir board: 309/309 postings extract and verify; department from the group heading, on-site/hybrid as stated |
| Pricing: real e-commerce | **Live-captured** | Shopify store (Death Wish Coffee): 24/24 cards verify after two fixes found live (repeated identical price, hidden quick-shop variant prices) |
| Pricing: test storefront | **Live-captured** | Books to Scrape: 20/20 |
| Mode A discovery, classification, freshness, resolution, company association, re-test, qualification | **Live-captured** | Firecrawl issue search (21 matches) → 4 issues examined end to end, 2 author profiles, 1 re-test; replayed in tests |
| Prospect source: YC directory | **Blocked** | Renders 0 companies without JavaScript, with and without a 6 s wait (2 attempts) |
| Prospect source: yc-oss | **Partial** | meta.json read live: 6,415 companies, "AI" tag 1,919, updated 2026-12-11. Tag file records not captured yet |
| Backend contracts for frontend | Offline tested | `src/lib/api/contracts.ts`, `docs/API_CONTRACT.md` |
| REST client, credit reservation, budgets | Offline tested | Concurrency regression tests pass; no live REST call |
| Outreach (constrained generation) | Offline tested | |
| LLM providers | Implemented, unverified | No model credentials |
| Batch orchestration | Partial | Client methods only |
| Supabase | Partial | Schema only |
| Frontend | Not started | |

## Mode A result (honest)

Search: open Firecrawl issues matching "scrape empty", 21 results. Four examined in full, plus #6199 read manually.

| Issue | What it reports | Our check | Decision |
|---|---|---|---|
| #3552 | Firecrawl Cloud agent burns its credit cap on SPA careers pages with no output | Re-tested the reported SmartRecruiters page with Olostep: rendered (status 200), but the board currently lists no jobs, so **inconclusive**. Author profile names no company | Rejected: no company association; proof inconclusive |
| #5956 | Self-hosted firecrawl-local returns react.dev's 404 page | Olostep returned the real React homepage (manual re-test). But: self-hosted, Cloud works per the author, fix PR #5960 open | Rejected: fix in progress, self-hosted |
| #5860 | Self-hosted PDF tables shift cells | No public URL to re-test; fix PR #5880 open | Rejected |
| #5717 | JSON extraction invents fields on an api.github.com 404 | Not re-testable by us: Olostep itself returned empty content for api.github.com JSON in two live attempts | Rejected (counts against Olostep, recorded) |
| #6199 | Self-hosted search timeout | Self-hosted, PRs #6216/#6307 linked, no URL | Rejected (examined manually, not in the automated run) |

**5 genuine public signals, 0 qualified leads.** None was fabricated or upgraded. Main reasons: most Firecrawl issues come from self-hosted users or SDK code, fixes are often already linked, and authors rarely name a company on their profile.

## Credits

| Round | Requests | Estimated | Actual |
|---|---|---|---|
| Earlier (Spotify, Greenhouse, Books, YC) | 4 | 4 | 4 (dashboard: 4,989 → 4,985) |
| This round | 24 | 24 (1 per scrape/map; map cost undocumented) | Not yet confirmed: the browser was unreachable. Expected dashboard balance: 4,961 |

Two of this round's requests returned no usable data (api.github.com JSON, twice) and one hit a wrong guessed path on yc-oss.

## Next integration steps

1. Allow `api.olostep.com` in the workspace network settings (or run locally) so the REST client makes its first live call.
2. Capture one yc-oss tag file (`tags/ai.json`) to confirm record fields, then import 5 prospects and run a 5-company live queue.
3. Mode A: widen the query (for example "blocked", "403", "cloudflare") and add a second competitor repo; expect few qualified leads.

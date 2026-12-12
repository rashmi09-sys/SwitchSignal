# Status (updated 2026-12-12, ~20:40 IST, Phase 2B)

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
| Prospect source: yc-oss | **Live-captured** | AI Assistant tag read in full (172 records, fields confirmed); selection rule in code |
| Backend contracts for frontend | Offline tested, with real example responses | `src/lib/api/contracts.ts`, `docs/API_CONTRACT.md`, `docs/examples/real` and `docs/examples/synthetic` |
| REST client, credit reservation, budgets | Offline tested | Concurrency regression tests pass; no live REST call |
| Outreach (constrained generation) | Offline tested | |
| LLM providers | Implemented, unverified | No model credentials |
| Batch orchestration | Partial | Client methods only |
| Supabase | Partial | Schema only |
| Frontend | Not started | |

## Phase 2B results

All captures through the Olostep connected tool (batch scraping), replayed through this code. The REST client has still made no live call.

### Mode B: five real companies, full workflow

Source: yc-oss `tags/ai-assistant.json` (172 companies, read in full). Rule: Active with a website, newest launch first, first 5 (`selectNewestActive`, reproducible from the committed capture).

| Company | Outcome | Why |
|---|---|---|
| Rezora IO | **READY_FOR_REVIEW** | Knowledge proof VERIFIED: 4 records from docs.rezora.io (found by the site map; the homepage never linked it). 4 outreach drafts pass every grounding check |
| Sisyphus Labs | PARTIAL | Only a homepage (other pages are translations). 1 record; no outreach |
| Luminary | PARTIAL | Only a homepage and a waitlist. 1 record; no outreach |
| Opsis | REJECTED | Autocomplete app: no supported use case on its site |
| Vexo | REJECTED | AI wristband: no supported use case on its site |

Live findings fixed in code: agent companies described as "AI voice agent" / "builds agents" were missed; translated and waitlist pages were picked as samples; docs subdomains weren't preferred; Mintlify underlined headings and skip-links broke titles and excerpts.

### Mode A: 7 competitor repositories

12 searches over Firecrawl, Firecrawl MCP, Crawl4AI, Crawlee (Apify), Tavily (Python and MCP), Exa (Python and MCP) and Jina Reader.

| Step | Count |
|---|---|
| Unique open issues listed | 161 |
| Screened out by rule (stale, spam/listing, self-hosted, feature or internal, not a data problem) | 137 |
| Examined in full | 24 (18 chosen by rule, 6 by manual triage, labelled) |
| Qualified | **0** |

Main reasons, from the records: fixes already in progress, no public page that failed, self-hosted deployments, and authors whose public profiles name no company. **Three verified opportunities were not supported by the evidence, so none are claimed.** The qualification rules were not loosened.

Live findings fixed in code: bare mentions of "alternative" were classed as switching intent; promotional links, competitors' own docs and placeholder domains were treated as failing pages; failing pages wrapped in r.jina.ai were missed; company-owned GitHub accounts (login matches its website) weren't recognised.

## Mode A result, Phase 2A (honest)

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

### Phase 2B
Dashboard: 4,961 → 4,879 = **82 credits** (budget 100). 70 are itemized in `docs/examples/credits-ledger.json`. 11 pages were paid twice: a batch looked stuck and unbilled, was partly resubmitted, then completed and billed. Lesson recorded: Olostep bills batches on completion. 12 credits are not explained by completed requests (a round-2 batch was still pending; render waits may cost more). Not confirmed.

### Phase 2A

| Round | Requests | Estimated | Actual |
|---|---|---|---|
| Earlier (Spotify, Greenhouse, Books, YC) | 4 | 4 | 4 (dashboard: 4,989 → 4,985) |
| This round | 24 | 24 (1 per scrape/map; map cost undocumented) | 24 (dashboard: 4,985 → 4,961). Map also cost 1 credit |

Two of this round's requests returned no usable data (api.github.com JSON, twice) and one hit a wrong guessed path on yc-oss.

## Next integration steps

1. Allow `api.olostep.com` in the workspace network settings (or run locally) so the REST client makes its first live call.
2. Capture one yc-oss tag file (`tags/ai.json`) to confirm record fields, then import 5 prospects and run a 5-company live queue.
3. Mode A: widen the query (for example "blocked", "403", "cloudflare") and add a second competitor repo; expect few qualified leads.

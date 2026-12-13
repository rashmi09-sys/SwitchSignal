# Status (updated 2026-12-13, Ice Edition)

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
| Batch orchestration and duplicate guard | Offline tested | `src/lib/olostep/batches.ts`: every submission recorded before the POST; same URL set reuses the batch; URLs in an unfinished or unknown batch cannot be resubmitted. Both live incidents are regression tests. Not yet used by a live run |
| Customer-site proof (agent knowledge) | **Live-captured** | Rezora IO on thegoodhartgroup.com (illustrative): 49 verified sections, 5 caller questions answered with citations, 1 declined |
| Business relevance assessment | Offline tested on real captures | `src/lib/research/relevance.ts`; runs before recipe selection, costs nothing |
| Supabase | Partial | Schema only. Proof sharing goes through a `SharingStore` interface; only the file backend exists, any other backend fails closed |
| Frontend (web/) | **Built, captured mode (Phase 4 redesign)** | Switchboard + 10 console routes + proof page; 18 Playwright tests on the production build; live results render through the same contracts (tested with a mocked transport); live mode never run against the real API (no credits authorized). See docs/WEB_APP.md |

## Final completion phase (13 Dec 2026)

- Founder-style outreach (`founderVariations` in `src/lib/outreach/generate.ts`): 3 subject angles, 4 variations, 5 channels, all from the verified-fact library. Validator adds one-question, 45-90 words, banned openers and generic CTAs, LinkedIn 300 characters and the illustrative-example disclosure. Shown in the Sky Email panel.
- Fresh discovery: `POST /v1/searches` client, request count parsing, dedupe, directory filter and already-researched exclusion, with stats. Mock-tested; **not called live**.
- `npm run live:validate`: the first direct REST run, for a machine with a key. Dry-run against a local mock server only.
- Credits spent in this phase: **0**. The workspace had no key and cannot reach api.olostep.com.
- Checks: 131/131 engine tests, 26/26 Playwright, TypeScript, ESLint and build clean.

## Ice Edition (0 credits)

Final design applied across every route: white header, navy waveform hero (supplied Signal.svg), review queue + prospect inspector with the six-topic caller test, Switchboard as an alternate view (fully visible on load; animation only on labelled replay), Signals, Proof Lab (results first, technical detail folded), Outreach, proof page ("Built for Rezora IO."), New Research with multi-prospect and CSV workflows, live proof pages behind the same approval gates. Visible copy cut substantially. Checks: 123/123 engine tests, 22/22 Playwright, TypeScript, ESLint and build clean; no overflow or console errors at 1920, 1440, 1280, 1024, 768, 390 and 375 px. No Olostep calls, no deployment, nothing sent.

## Phase 4: frontend redesign (0 credits, superseded visually by Ice)

Redesigned from the approved Switchboard reference: forest / ivory / lime tokens, Space Grotesk, DM Sans and DM Mono, horizontal navigation, and the interactive Switchboard as the new home. The Switchboard, proof page, Proof Lab, workspace, Prospects, Discover, Outreach and New Research were rebuilt. Outreach now links each sentence to the generator's recorded evidence when the text matches word for word, and never invents a mapping. Live results stored by `/api/research` now appear in the app, labelled Live run. Proof sharing persistence sits behind a fail-closed store interface. Checks: 122/122 engine tests, 18/18 Playwright, TypeScript, ESLint and the production build are clean; no console errors or horizontal overflow from 375 to 1920 px. No Olostep calls, no deployment, nothing sent.

## Phase 3: web app (0 credits)

Next.js 16 app in `web/`, reading a snapshot generated by the engine from the captures (`npm run web:snapshot`). Verified against the repository while building it:

- Competitors: **6 companies across 9 repositories** (Firecrawl ×2, Tavily ×2, Exa ×2, Crawl4AI, Crawlee, Jina Reader). Earlier notes said 7.
- Signals: 161 listed, 137 screened out, 24 examined, 17 with real pain (12 technical, 5 cost), 0 qualified.
- Credits: 4,989 → 4,867 = 122 (4 + 24 + 86 + 0 + 8); 23 duplicate, 2 unexplained, 0 pending.
- Olostep request log: all 48 of this project's requests (dashboard page 1); every one returned 200.
- Palantir and Death Wish Coffee fixtures are saved excerpts (3 of 309, 3 of 24); the app shows them as such.

Engine fix found through the web demo: a one-keyword caller question ("Do you have a pool?") was answered from an unrelated meaning ("our pool of Private Exclusives"). The answer engine now declines questions with fewer than two key terms (regression test added). The engine's file store got bundler hints so the web build does not trace the whole project.

## Phase 2D: Rezora customer-site proof (8 credits, approved 8)

**Illustrative example only.** thegoodhartgroup.com is a public real-estate website chosen as an example of the kind of business Rezora IO serves. No relationship between that business and Rezora IO, or with us, is known or implied, and it has not been contacted.

Captured through the Olostep connected tool and replayed through this code. Rezora's homepage was replayed from Phase 2B (no new spend). The REST client has still made no live call.

| | Result |
|---|---|
| Pages | 5 scraped, all 200: the two pages Rashmi chose, then contact, the working-with-us FAQ and a 2018 Compass FAQ picked by the new customer-site selector from a 2,439-URL map |
| Dataset | **49 verified sections** across offices, service area, programs, process, client situations, brokerage and availability. 7 sections dropped as **stale** (the 2018 post, which gives an old temporary office address) |
| Left out by rule | The contact card naming individual agents with their emails; the "Talk To Our Experts" block repeated on every page; testimonials; forms |
| Caller questions | 5 of 5 answered by word-for-word quotes with the source page: service area, help paying for repairs (Compass Concierge: up to five percent of list price or 25,000), military PCS moves, main office (1004 King Street, Alexandria), weekend availability |
| Unsupported question | "What commission rate do you charge sellers?" **declined**: the site never states it |
| Technical proof | VERIFIED, 7 of 7 checks including `agent_demo` |
| Business relevance | strong: Rezora sells an AI voice agent to real-estate businesses; this is the data such an agent needs |
| Buying intent | **none**: no public signal of demand. A verified proof is not intent |
| Outreach | 4 drafts, every sentence from the verified-fact library, all checks pass. Not sent |
| Proof page | Draft (public route 404 until a named person approves). Labelled illustrative; includes the demo |

Live findings fixed in code: the selector treated `/guide/` blog posts as docs and ranked individual listings as business facts; FAQ pages named `/faq-about-…` weren't recognised; Olostep's markdown joins styled heading words ("WeDoThingsDifferently"); link-only buttons leaked into content; a 2018 post gave an outdated office address; common words ("sell", "help") let the retriever answer a repairs question from an unrelated section, so terms are now weighted by rarity.

Credits: dashboard 4,875 → 4,867 = **8** for 6 logged requests (estimate 6). The logs don't show per-request cost; the map that returned 2,439 URLs is the likely reason. Not confirmed.

**Backend scope is now frozen. Next: frontend on `docs/API_CONTRACT.md`.**

## Phase 2C results (no credits spent)

### Three separate questions, no combined score

Every opportunity now carries an `assessment` with three independent answers:

1. **Technical proof**: did extraction work? (`VERIFIED`, `PARTIAL`, `INSUFFICIENT_EVIDENCE`, `FAILED`, `NOT_RUN`)
2. **Business relevance**: why would this company care? (`strong`, `moderate`, `weak`, `none`, with the segment, the verticals it serves, the reason, and the copied phrases it rests on)
3. **Buying intent**: is there evidence of demand? (`explicit`, `indirect`, `none`; product fit alone is `none`)

They are not added together. Outreach needs a VERIFIED proof **and** strong or moderate relevance. Ranking sorts by eligibility, then relevance, then technical proof, then intent; `score.total` only breaks exact ties.

Relevance is decided **before** a proof runs, so credits go to the sample the company would care about:

| Segment (from the prospect's own site) | Strong proof | Weak proof |
|---|---|---|
| Vertical AI agent (voice, calling, receptionist, support) serving named verticals | A **customer's** public site in that vertical turned into source-linked knowledge (services, FAQ, service areas first) | Its own docs |
| Agent / knowledge / RAG platform | (moderate) source-linked knowledge from its own docs | |
| Recruiting platform | Other employers' boards (configured) | Its own careers board |
| E-commerce intelligence | Stores in its customers' market (configured) | Its own catalog |

If the strong proof needs a sample site that is not configured, the run stops at `RECIPE_SELECTED` with reason `needs_customer_sample` and spends nothing. `--allow-weak-proof` runs the weaker one, which can be technically VERIFIED and still gets no outreach (`weak_business_relevance`).

### Effect on the real Phase 2B captures (replayed)

| Company | Technical | Relevance | Intent | Outcome now |
|---|---|---|---|---|
| Rezora IO | NOT_RUN | **strong**: AI voice agent for real estate and home services; needs a real-estate business site | none | Waits at RECIPE_SELECTED for a customer site. Forced own-docs proof: VERIFIED but weak, no outreach |
| Sisyphus Labs | PARTIAL | moderate | none | PARTIAL, no outreach |
| Luminary | PARTIAL | moderate | none | PARTIAL, no outreach |
| Opsis, Vexo | NOT_RUN | none | none | REJECTED before any proof |

Mode A, the 24 examined issues: technical NOT_TESTABLE 16, NOT_RUN 8; relevance none 24; intent indirect 17, none 7. Real pain is common; a named company behind it is not.

### Batches and credits

- Round-2 batch `batch_nmnhhg74o6sv` completed and billed 4. One new candidate (firecrawl #4712); not fetched.
- Phase 2B is fully reconciled from Developer > Logs: **86 credits** (4,961 → 4,875), 0 unexplained. The "dropped" discovery batch `batch_10qt0zwmybej` had in fact run (12). 23 credits paid for duplicate work. Details in `docs/examples/credits-ledger.json`.
- Duplicate submissions are now blocked in code (above). CLI: `batch list`, `batch status <id>`, `batch resolve`.

## Phase 2B results

All captures through the Olostep connected tool (batch scraping), replayed through this code. The REST client has still made no live call.

### Mode B: five real companies, full workflow

Source: yc-oss `tags/ai-assistant.json` (172 companies, read in full). Rule: Active with a website, newest launch first, first 5 (`selectNewestActive`, reproducible from the committed capture).

| Company | Outcome | Why |
|---|---|---|
| Rezora IO | READY_FOR_REVIEW in 2B; **superseded in 2C** (see above) | Knowledge proof VERIFIED: 4 records from docs.rezora.io (found by the site map; the homepage never linked it). Technically sound, commercially weak: its own docs |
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
Dashboard: 4,961 → 4,875 = **86 credits** (budget 100), every credit matched to a request in Developer > Logs. 23 paid for duplicate work: 12 for a discovery batch recorded as not run after its connection dropped (it ran), 11 for pages resubmitted from a batch that looked stuck. Both cases are now blocked in code.

### Phase 2C
0 credits.

### Phase 2D
8 credits (approved 8): 1 map + 5 scrapes; 2 above the per-request estimate, not itemized by Olostep. Balance 4,867.

### Phase 2A

| Round | Requests | Estimated | Actual |
|---|---|---|---|
| Earlier (Spotify, Greenhouse, Books, YC) | 4 | 4 | 4 (dashboard: 4,989 → 4,985) |
| This round | 24 | 24 (1 per scrape/map; map cost undocumented) | 24 (dashboard: 4,985 → 4,961). Map also cost 1 credit |

Two of this round's requests returned no usable data (api.github.com JSON, twice) and one hit a wrong guessed path on yc-oss.

## Next integration steps

1. Frontend on top of `docs/API_CONTRACT.md` and the generated examples (`docs/examples/real/rezora-customer-site-*.json`, `proof-page-draft.json`).
2. First live REST call on a Mac (`docs/LOCAL_SETUP_MAC.md`): `credits` first, which is free.

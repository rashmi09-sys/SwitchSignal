# SwitchSignal

**Prove it before you pitch it.**

SwitchSignal is an outbound agent that does a small piece of real work for a prospect with [Olostep](https://www.olostep.com) *before* anyone writes to them. It reads the company's site, picks a sample job that fits what they do, runs it, checks every row against its source page, and only then drafts outreach that points to the finished sample. If the sample doesn't hold up, it says so and drafts nothing. **No proof, no pitch.**

Built for the Olostep *Agents at Work* hackathon, combining problem #8 (Lead Finder) and #3 (Personalized Outreach Agent). The first customer is Olostep itself.

## How Olostep is used

| Step | Olostep endpoint | What it does here |
|---|---|---|
| Read the prospect's homepage | `POST /v1/scrapes` (html + markdown) | Title, description, headings and links decide the use case |
| Find documentation pages | `POST /v1/maps` | Lists the docs site so the knowledge recipe can pick real articles |
| Collect the sample | `POST /v1/scrapes` | Docs pages (markdown), job boards and catalogs (html) |
| Large queues (client ready, orchestration in Phase 2) | `POST /v1/batches`, `GET /v1/batches/{id}`, `GET /v1/batches/{id}/items`, `GET /v1/retrieve` | Polling with a deadline, cursor pagination, per-item retrieval |
| Credit check | `GET /user/credits/info` | `npm run cli -- credits` |

Every call goes through one client (`src/lib/olostep/client.ts`) that logs the endpoint, status, duration, retries, cache use and **the `credits_consumed` Olostep reports**. If Olostep doesn't report a cost, it's recorded as unknown and never counted as zero.

Extraction and verification are plain code, not an LLM. Olostep fetches the pages, and deterministic parsers turn them into rows that can be checked against the page they came from.

## Mode A: competitor pain discovery

`node src/cli.ts competitors github firecrawl/firecrawl --query "scrape empty" --max 4`

Olostep reads GitHub's issue search page, each issue, and the author's public profile, then re-runs the reported public page through Olostep. Every issue gets an observation, an interpretation and an action, and a decision with all its reasons. A lead qualifies only if the issue is open, recently active, has no fix in progress, the author's profile names a company, and the Olostep re-test worked. Across 7 competitor repositories (Firecrawl, Crawl4AI, Crawlee, Tavily, Exa, Jina Reader), 161 issues were screened and 24 examined in full; **none qualified**, and every record says why (see `docs/STATUS.md`). On five real YC companies, Mode B's one technically verified proof (Rezora IO's own docs) was later judged commercially weak; proven again on an illustrative customer website, it became a strong, verified opportunity (see below).

## Three questions, never one score

Before any proof runs, SwitchSignal decides what would matter to the company (`src/lib/research/relevance.ts`). Each opportunity then carries three separate answers:

1. **Technical proof**: did extraction work?
2. **Business relevance**: why would this company care?
3. **Buying intent**: is there public evidence of demand? Product fit alone counts as none.

Outreach needs a verified proof **and** strong or moderate relevance. Example from a real run: Rezora IO sells AI calling agents to real-estate and home-services businesses. A clean copy of its own docs verified technically but is commercially weak. The sample that would matter is one of *its customers'* websites turned into knowledge its calling agent can answer from. Without such a site configured, the run stops before spending:

```bash
node src/cli.ts prospect https://rezora.io --customer-site "real estate=https://www.thegoodhartgroup.com/|https://www.thegoodhartgroup.com/selling-your-home/"
```

With a public brokerage site as an **illustrative** example (no relationship implied; not contacted), the real run produced 49 verified, source-linked sections. A demo calling agent answered 5 realistic caller questions with word-for-word quotes and sources, and declined to answer the commission question the site never addresses. Technical proof: VERIFIED. Business relevance: strong. Buying intent: none. Cost: 8 Olostep credits. See `docs/examples/real/rezora-customer-site-*.json`.

## The three proof recipes

| Recipe | For | Sample produced | What verification checks |
|---|---|---|---|
| **Knowledge** | AI agents, assistants, AI search, docs products | Source-linked records from their public docs | Excerpts copied word for word, no boilerplate repeated across pages, no duplicates |
| **Jobs** | Recruiting platforms, job boards | Open roles from Greenhouse or Lever boards | Title and location sit inside the listing their link points to; remote status and salary only when stated |
| **Pricing** | E-commerce and price intelligence | A dated price snapshot | Each product is found again in exactly one card, and its price, link and availability must all match that card; ranges and conflicting prices rejected |

At least 3 verified rows → `VERIFIED`. 1–2 → `PARTIAL` (no outreach). A reachable page with nothing usable → `INSUFFICIENT_EVIDENCE`. Rows that fail are dropped and listed with the reason.

## Web app

A Next.js console in `web/` (same repo, npm workspace) over the same engine: Overview, Discover, Prospects, opportunity workspaces, Proof Lab with a caller demo, Outreach review, Activity, Credits, Settings, and a shareable proof page that stays private until a named person approves it. It runs on captured Olostep data with no credentials; live research needs a key, an operator token and an explicit spending confirmation.

```sh
npm ci && npm run web:dev   # http://localhost:3000
```

Routes, checklist, tests, deployment notes and limitations: [docs/WEB_APP.md](docs/WEB_APP.md). Screenshots: `docs/screenshots/ice/`. The app opens on the Prospects workspace (`/prospects`); the Switchboard is an alternate view.

## Run it

Needs Node 22.18 or later (TypeScript runs natively, no build step).

```sh
npm install
npm test                 # 116 tests: 95 new + the starter's 21
npm run typecheck

# Offline demo on synthetic .test sites. Spends nothing.
npm run cli -- prospect https://agentdocs.test/ --replay tests/fixtures/synthetic

# Live, with your key in .env (see .env.example)
node --env-file=.env src/cli.ts credits
node --env-file=.env src/cli.ts estimate
node --env-file=.env src/cli.ts prospect https://some-company.com

# Monday-morning queue
node --env-file=.env src/cli.ts queue import prospects.csv --source "YC AI directory 2026-12-12"
node --env-file=.env src/cli.ts queue run --limit 5
node --env-file=.env src/cli.ts queue report

# Proof pages are drafts until a named person approves them
node src/cli.ts proof approve <token> --by "Your Name"
node src/cli.ts proof export <token> --format csv --out sample.csv
```

`queue run` saves after every company, so it resumes where it stopped. When credits run out it stops cleanly and leaves the rest pending.

## Spending guards

- Every call reserves its estimated cost before it is sent and settles it after (`src/lib/credits/ledger.ts`). The check and the hold happen in one step, so simultaneous calls cannot overspend. Calls with no estimate are refused.
- Each attempt is recorded as charged, not charged (4xx, 429, failed GETs) or ambiguous (a chargeable POST with no answer or a 5xx). Ambiguous calls stay counted at their estimate.
- Per-run and per-prospect limits: `SWITCHSIGNAL_MAX_CREDITS_PER_RUN` (default 60) and `SWITCHSIGNAL_MAX_CREDITS_PER_PROSPECT` (default 25).
- An HTTP 402 halts all further spending.
- A chargeable POST that times out or returns 5xx is **never retried**, because it may already have run. GETs, 429s and Olostep's documented `scrape_poll_timeout` are retried with backoff, at most twice.
- Identical requests are served from a local cache (`.cache/`, 24 hours by default).
- Replay runs store data in a separate `data-replay/` folder, so synthetic numbers never mix with real ones.
- Batches are recorded before they are submitted (`src/lib/olostep/batches.ts`). The same URL set returns the existing batch; URLs in an unfinished batch, or one whose submission lost its connection, cannot be submitted again until a person checks Developer > Logs and runs `batch resolve`. Olostep bills batches on completion, so an unchanged balance proves nothing.
- No credits are spent on a weak proof when a relevant one needs input (`needs_customer_sample`).

Worst case per prospect is about 7 credits: 1 homepage scrape, plus 1 map and 5 page scrapes for the knowledge recipe. That's an estimate until live runs report actual costs.

## Safety

- API keys stay server-side; the reproducible code on proof pages uses `$OLOSTEP_API_KEY`.
- Only public http(s) domains are accepted: no IPs, localhost, internal hosts, credentials in URLs, or unusual ports.
- Scraped text is treated as untrusted. LLM prompts wrap it in delimiters it cannot close, and every model output is schema-validated.
- Outreach is assembled only from a fixed library of sentences built from verified facts, plus neutral questions and courtesy lines. An LLM can only choose and order sentence ids. Any text outside the library fails validation, so a draft cannot claim something the proof doesn't show. Nothing is ever sent automatically.
- Proof pages have 192-bit random tokens, start as drafts, need a named approver to be served, and can be revoked. Emails and phone numbers are redacted from exports.
- CSV exports neutralize spreadsheet formulas.
- Parser test storefronts (Books to Scrape, Web Scraper) can be run with `--allow-fixture` but are always rejected as prospects.

## Project layout

```
src/
  cli.ts                  CLI entry point
  types/index.ts          Shared contracts for the engine and the future frontend
  schemas/olostep.ts      Zod schemas for Olostep responses
  lib/olostep/            Client, error classes, offline replay transport
  lib/credits/            Estimates, budgets, ledger
  lib/recipes/            knowledge, jobs, pricing (collect -> extract -> verify)
  lib/verification/       Price parsing
  lib/research/           Homepage research and recipe selection
  lib/qualification/      States, rejection reasons, the outreach gate
  lib/scoring/            Explainable ranking
  lib/outreach/           Grounded drafts and the fabrication checker
  lib/proof/              Proof page contract, approval, revocation, exports
  lib/signals/            Mode A: GitHub issue signals (classification only so far)
  lib/jobs/               CSV import, resumable queue, metrics
  lib/storage/            File store and cache (Supabase schema in supabase/migrations)
  lib/llm/                Optional provider-independent LLM
tests/unit/               Behaviour tests
tests/fixtures/captured/  Real Olostep captures
tests/fixtures/synthetic/ Invented sites on .test domains, labelled synthetic
legacy/                   The original starter and its 21 tests, unchanged
docs/                     Status, API contract, original starter README
```

## Status

See [docs/STATUS.md](docs/STATUS.md) for what is live-verified, what is offline-tested and what is still to build. In short: all three recipes and Mode A have run on real pages captured through Olostep's connected tool, but our REST client has not yet made a live call, and the YC directory is replaced by the yc-oss export. To make that first live call on a Mac, follow [docs/LOCAL_SETUP_MAC.md](docs/LOCAL_SETUP_MAC.md).

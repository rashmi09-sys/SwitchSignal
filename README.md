# SwitchSignal

**Prove it before you pitch it.**

What if your first cold email already contained the solution?

**Live demo:** https://switchsignal.vercel.app (saved demo, no credentials needed)  
**Code:** https://github.com/rashmi09-sys/SwitchSignal  
**Launch film:** 1:52 walkthrough of the real app, made reproducibly from `film/` (see [film/NARRATION.md](film/NARRATION.md))

SwitchSignal finds companies that might need web data, does a small piece of their actual work with [Olostep](https://www.olostep.com), checks every row against the page it came from, and only then drafts an email that points to the finished sample. If the sample doesn't hold up, it says so and drafts nothing. No proof, no pitch.

Built for the Olostep **Agents at Work** hackathon, combining problem #8 (Lead Finder) and #3 (Personalized Outreach Agent). The first customer is Olostep itself: every good SwitchSignal email is also a working Olostep demo.

![SwitchSignal home](docs/screenshots/final/desktop-01-home.png)

## Quick start (no credentials, spends nothing)

Needs Node 22.18 or later.

```sh
npm ci
npm run web:build
npm run web:start        # http://localhost:3000, the saved demo
```

Everything you see without credentials is replayed from real Olostep captures and is labelled that way. Nothing is sent, published or charged.

## How we used Olostep

| Capability | Endpoint | Used for | Why | Status | Cost |
|---|---|---|---|---|---|
| Scrape | `POST /v1/scrapes` | Prospect homepages, sample pages (docs, customer sites, job boards, catalogs), GitHub issues | Clean markdown and html that deterministic parsers can verify | Real pages captured through Olostep's connected tool, replayed through our REST client code in tests and the demo | Reported per call; ~1 credit per page |
| Map | `POST /v1/maps` | Listing a site so the recipe picks real fact pages (2,439 URLs on the Rezora example site) | Page selection without crawling everything | Connected-tool capture, replayed | ~1 credit |
| Batch | `POST /v1/batches`, `GET /v1/batches/{id}` and `/items`, `GET /v1/retrieve` | Mode B and Mode A collection at volume | One job instead of dozens of calls | Used through the connected tool in Phase 2B; REST orchestration offline-tested with a duplicate guard | Billed on completion |
| Search | `POST /v1/searches` | Fresh company discovery from a plain-English request | The saved directory is not the whole web | REST client implemented and mock-tested. **Not yet called live** | Estimated 5 credits; reserved before sending |
| Credits | `GET /user/credits/info` | Balance before and after a live run | Real numbers, not our estimate | Implemented; **not yet called live from the app** | Free |

Four kinds of data appear in this repo, and the app labels each one:

- **Connected-tool captures**: real Olostep responses collected through Olostep's MCP tool during the hackathon. They prove the pages and the parsers, not our HTTP client.
- **Direct REST**: our own client (`src/lib/olostep/client.ts`) talking to `api.olostep.com`. Run it with `npm run live:validate` (below). Results show up in the app as "Live run".
- **Offline replay**: the captures fed back through the real client and pipeline in tests and the demo.
- **Synthetic**: invented `.test` sites, used only in tests and labelled synthetic.

The REST client has not made a live call yet. The build environment for this submission had no key and blocks `api.olostep.com`, so the first direct call is one command on a machine with a key.

## The problem

Cold outreach for a data product says "we can help with your data". Every vendor says that. The buyer has no way to tell who can actually do the work, so they ignore all of it. Meanwhile the real proof (a sample on their own kind of data) only shows up after a sales call, which most prospects never take.

## The idea

Do the sample first. Pick the piece of work that would matter to this specific company, run it with Olostep, verify it like an auditor, and make the email about that result. If there's nothing that would matter, or the result is weak, don't write.

## How it works

```mermaid
flowchart LR
  A[Request<br/>'voice AI companies for dental clinics'<br/>or a list of websites] --> B[Discover<br/>search or saved list<br/>dedupe, drop directories]
  B --> C[Research<br/>homepage scrape]
  C --> D{What would matter<br/>to this company?}
  D -- nothing --> R[Rejected,<br/>with the reason]
  D -- recipe --> E[Collect<br/>map + scrapes]
  E --> F[Verify every row<br/>against its source page]
  F -- weak or partial --> R
  F -- verified --> G[Three separate answers:<br/>technical proof, business relevance, buying intent]
  G -- relevant --> H[Draft outreach<br/>from verified facts only]
  H --> I[Human review<br/>nothing is sent]
  I --> J[Private proof page<br/>approve, share, revoke]
```

In the app the journey is one strip: **Discover → Research → Build → Verify → Write → Review**. Each step opens its real output: the company list, the researched prospects, the three proof recipes, the verified answer test, the drafts, and the review queue.

Two ways in:

- **Mode A, find new customers.** From a plain-English request ("Find 10 AI voice agent companies serving dental clinics") SwitchSignal reads the count, runs one Olostep search, removes directories, duplicates and companies already researched, and shows requested / found / duplicates / already researched / new / estimated cost / ceiling before anything is spent. A search result is a candidate, never a lead. It also watches competitors' public issue trackers for pain signals (below).
- **Mode B, research companies you already have.** Paste websites, upload a CSV, or pick from the saved directory of 172 YC "AI assistant" companies. Select, remove, review the estimate, cancel mid-run, and see every failure with its reason.

## What is an agent here, and what isn't

SwitchSignal is one pipeline with one decision loop, not a swarm. Being precise about which parts decide things:

| Stage | Component | What it is |
|---|---|---|
| Discover | `lib/discovery/web.ts`, saved yc-oss directory, `lib/signals/` | Deterministic: request parsing, Olostep search, dedupe, directory filter; signal stage rules |
| Research | `lib/research/company.ts` | Deterministic recipe choice from homepage evidence. **Optional LLM** may pick the recipe, accepted only if every phrase it quotes is on the page |
| Build | `lib/recipes/` (knowledge, jobs, pricing) | Deterministic collect → extract with Olostep scrapes and maps |
| Verify | `lib/recipes/*` verify steps, `lib/agent/answer.ts` | Deterministic checks against the source page. The "test agent" that answers caller questions is deterministic retrieval with quotes, a demonstration, not an LLM agent |
| Write | `lib/outreach/generate.ts` | Deterministic sentence library and validators. **Optional LLM** only chooses and orders sentence ids; any free text fails validation |
| Review | Web app, proof approval | A human approves; nothing is sent |
| Orchestration | `lib/pipeline/prospect.ts`, `lib/jobs/` queue | The agent loop: for each company it decides whether to continue, which recipe to run, when to stop spending, and whether outreach is allowed, recording the reason at each step |

No LLM was configured for the saved demo, so every result shown came from the deterministic paths.

## Three answers, never one score

1. **Technical proof**: did the extraction work and survive verification?
2. **Business relevance**: why would this company care about this sample?
3. **Buying intent**: is there public evidence they want to buy? Product fit alone counts as none.

Outreach needs a verified proof **and** strong or moderate relevance. Buying intent is reported, never assumed.

## Case study: Rezora IO

Rezora IO sells AI calling agents to real-estate and home-services businesses.

1. **First attempt.** SwitchSignal mapped Rezora's site, found its docs subdomain, and turned the docs into 4 verified, source-linked records. Technically clean. Commercially weak: nobody at Rezora needs their own docs read back to them.
2. **What would matter.** Rezora's work is getting each new customer's website into an agent. So the sample should be one of *its customers'* sites.
3. **Second attempt.** Using a public brokerage website, The Goodhart Group, purely as an **illustrative, independent example** (no relationship with Rezora known or implied; nobody contacted), Olostep mapped 2,439 URLs. SwitchSignal picked 5 fact pages and verified **49 usable sections**, leaving out 7 from a 2018 page that were out of date.
4. **The demo.** A test answering module, answering only from those 49 sections, answered 5 realistic caller questions with a word-for-word quote and its source page. Asked about the commission rate, which the site never states, it declined instead of guessing.
5. **Result.** Technical proof: VERIFIED. Business relevance: strong. Buying intent: none. Cost: 8 Olostep credits.

This is a test agent on public data. Rezora's actual product was not tested.

![Test answers with the declined commission question](docs/screenshots/final/desktop-05-verify-test-answers.png)

![Proof Lab: the three proof types and the Rezora sample](docs/screenshots/final/desktop-04-build.png)

## Founder-style outreach

Every draft is assembled from a library of sentences, each tied to a verified fact, or a question or hedge that claims nothing. An optional LLM can only choose and order sentence ids. A validator then checks every draft:

- every sentence comes from the library, so no invented numbers, savings, relationships or availability
- one specific closing question; no "Thoughts?", "15 minutes?", "Hope you're doing well", "Quick question" or em dashes
- 45 to 90 words for a cold email; a LinkedIn connection note under 300 characters
- the illustrative example is disclosed in every cold email

For each eligible opportunity it produces three subject lines with different angles, four variations (proof-first, best case / worst case, problem-first, founder to founder) and five channels (cold email, LinkedIn connection, LinkedIn message, two follow-ups). A suggested meeting time ("Tuesday Dec 15 at 11:10 AM ET") is editable and never implies a calendar was checked. For Rezora:

> **Subject:** The question I wouldn't let the agent answer
>
> I gave a test agent five pages from a public real estate website.
>
> It answered five caller questions with sources.
>
> The last one asked: "What commission rate do you charge sellers?"
>
> It refused to guess.
>
> The 49 verified sections and the working example are here: {{PROOF_URL}}
>
> The real estate business is an independent example. I have not contacted them or tested your product.
>
> When a real estate business joins Rezora IO, who decides which questions should still go to a human?

Nothing is ever sent from SwitchSignal. Editing a draft clears its approval.

![Founder-style variations](docs/screenshots/final/desktop-06-write-email.png)

## Rejected leads are results too

| Where | Outcome |
|---|---|
| Five newest active YC "AI assistant" companies | Rezora IO: verified (above). Sisyphus Labs and Luminary: PARTIAL, only a homepage or a waitlist, so no outreach. Opsis (autocomplete app) and Vexo (AI wristband): rejected before spending on a proof |
| Competitor pain signals: 6 competitors across 9 public GitHub repositories | **161 issues listed, 137 screened out, 24 examined in full, 17 with real pain, 0 qualified** |

Mode A found plenty of pain: SPA pages returning nothing, self-hosted timeouts, PDF tables shifting. None qualified, because a technical complaint is not buying intent, an issue author is not a decision-maker, and most had a fix in progress or no company behind them. Every record keeps its reasons. SwitchSignal never contacts anyone through an issue thread.

The first pass merged four questions into one pass/fail. Signals now move through separate stages (`src/lib/signals/stages.ts`): **research needed** (real data-access pain Olostep could address, no company yet), **opportunity** (identified company), **outreach ready** (plus a verified Olostep test) and **dismissed**. Re-running all 161 saved signals: **15 research needed, 0 opportunity, 0 outreach ready, 146 dismissed**. No company was identified for any author, so zero is still the honest number for outreach. Labels were corrected too: the 5-second sitemap idle is Performance, not commercial friction, and a missing `creditsUsed` field is an integration bug, not pricing.

We then re-read all 15 research-needed issues (free, public GitHub pages; results in `web/data/signal-research.json`). 13 were read, 2 hit a fetch limit. **None names a company** the reporter works for, so none became an opportunity. 7 name a public page that fails, so their next step is an Olostep test of that page; 2 mention cost (46 credits charged for a header-only PDF; about 900 credits for a batch with no output). One commenter promoted their own product; that is a vendor, not the reporter, and is not recorded as an association.

## Three proof recipes

| Recipe | For | Sample | What verification checks |
|---|---|---|---|
| **Knowledge** | AI agents, assistants, support and search products | Their docs, or an illustrative customer website, as cited knowledge sections | Text copied word for word, no repeated page chrome, no stale dated content, no personal contact details |
| **Jobs** | Recruiting platforms, job boards | Open roles from public Greenhouse or Lever boards | Title and location sit inside the listing the link points to; remote and salary only when stated |
| **Pricing** | E-commerce and price intelligence | A dated price snapshot | Each product found in exactly one card with a matching price, link and availability; ranges and conflicts rejected |

At least 3 verified rows is `VERIFIED`; 1 or 2 is `PARTIAL` with no outreach. Rows that fail are kept with the reason.

## Credit economics

| | Credits |
|---|---|
| Starting balance (dashboard) | 4,989 |
| Balance after all hackathon work | 4,867 |
| Spent | **122** (4 + 24 + 86 + 0 + 8 across phases) |
| Paid for duplicate work | 23 |
| Unexplained | 2 |
| Spent in the final phase | 0 |

The 23 duplicate credits came from two batch mistakes. A discovery batch whose connection dropped was recorded as "not run", and we sent it again; it had run (12 credits). Pages from a batch that looked stuck were resubmitted (11 credits). Olostep bills batches on completion, so an unchanged balance proved nothing.

The fix is in code (`src/lib/olostep/batches.ts`): every batch is recorded before it is sent, the same URL set reuses the existing batch, and URLs in an unfinished or unknown batch cannot be sent again until a person checks Developer > Logs. Both incidents are regression tests.

Other guards: every call reserves its estimated cost before it is sent, inside per-run and per-prospect ceilings; a chargeable POST that times out is never retried; an unknown cost counts at its estimate, never as zero; a 402 stops all spending. Researching one company costs about 7 credits (1 homepage, 1 map, up to 5 pages). A search is estimated at 5.

## Architecture

```
src/                      Engine (TypeScript on Node 22, zod, cheerio)
  lib/olostep/            REST client, batches with duplicate guard, offline replay
  lib/credits/            Estimates, ceilings, the reservation ledger
  lib/discovery/          Search, request parsing, dedupe, directory filter
  lib/research/           Homepage research, relevance, recipe selection
  lib/recipes/            knowledge, jobs, pricing: collect, extract, verify
  lib/agent/              Test calling agent that answers only from verified rows
  lib/qualification/      States, rejection reasons, the outreach gate
  lib/outreach/           Sentence library, founder variations, validators
  lib/proof/              Proof pages: draft, approve, revoke, export
  lib/signals/            Competitor issue signals
web/                      Next.js 16 app over the same engine (Sky home + workspace)
scripts/live-validate.ts  The direct REST validation run
tests/                    Engine tests and captured / synthetic fixtures
docs/                     Status, web app notes, screenshots, real examples
```

## Run a live validation (your key, your machine)

```sh
cp .env.example .env     # put OLOSTEP_API_KEY in .env; never commit it
OLOSTEP_API_KEY=... LIVE_CONFIRM=yes LIVE_MAX_CREDITS=40 npm run live:validate
npm run web:dev          # the result appears as "Live run"
```

It checks the balance (free), runs one search ("AI voice agent companies serving dental clinics" unless `LIVE_QUERY` is set), drops directories, duplicates and the five companies already researched, researches up to `LIVE_PROSPECTS` (1 to 3) new companies through the full pipeline, checks the balance again and writes a validation record. It stops before exceeding `LIVE_MAX_CREDITS` (hard limit 100).

Live research from the web app also needs `SWITCHSIGNAL_MODE=live`, `SWITCHSIGNAL_OPERATOR_TOKEN` (24+ characters) and an explicit cost confirmation per run, capped at 10 credits per request.

## Testing

```sh
npm run check            # typecheck + 134 engine tests (113 SwitchSignal + the starter's 21)
npm run web:check        # TypeScript + ESLint for the web app
npm run web:build
npm run test:e2e -w switchsignal-web   # 26 Playwright tests
```

An interaction audit clicked all 385 visible controls across 12 routes of the production build: no failed clicks, no console errors, no dead controls (`docs/INTERACTION_AUDIT.md`).

Tests cover discovery parsing and counts, dedupe and directory filtering, search cost refusal before the network, proof selection on the real 2,439-URL map, the 49/7 verification, the caller test and refusal, outreach grounding, subject lines, banned openers, closing questions, best/worst wording, meeting times, disclosures, the credit ledger, duplicate batches, proof approval and revocation, partial results, CSV import and cancellation. Pages were checked for horizontal overflow at 1920, 1440, 1280, 1024, 768, 390 and 375 px.

## Privacy and responsible outreach

- API keys stay server-side. Proof pages show reproducible code with `$OLOSTEP_API_KEY`, never a key.
- Only public http(s) domains are accepted: no IPs, localhost or internal hosts.
- Scraped text is untrusted. It is wrapped in delimiters before any LLM sees it, and every model output is schema-validated.
- Emails and phone numbers are removed from exports; personal contact cards are excluded from samples.
- Proof pages start as private drafts with 192-bit random tokens, need a named approver, and can be revoked. Without a configured store, sharing fails closed. No proof page is public.
- No message is ever sent automatically, and nobody is contacted through a competitor's issue tracker.

## Engineering decisions

- **Relevance separate from intent.** A perfect sample for a company with no demand is still a cold email. Keeping the two apart stopped us calling 17 complaints "leads".
- **Deterministic verification.** Rows are checked by code against the captured page, not by asking a model whether they look right.
- **Refusing unsupported outreach.** If a sentence can't be traced to evidence, the draft fails. A shorter honest email beats a persuasive invented one.
- **Keeping rejected leads.** Rejections, with reasons, are how you trust the one that passed.
- **Credit reservation.** Cost is held before a call is sent, so parallel calls can't overspend and a lost response is never treated as free.
- **Why the Rezora proof changed.** Its own docs verified but wouldn't matter to Rezora. Re-proving it on the kind of site its customers have turned a weak lead into a strong one for 8 credits.

## Known limitations

- The REST client, including `/v1/searches` and the credits check, has not made a live call. Everything live in this repo came through Olostep's connected tool.
- Natural-language requests are parsed by rules (count, domains, keywords), not by an LLM planner. The optional LLM only orders outreach sentences.
- Search returns at most 20 results per call; larger requests need several searches and cost more.
- Proof sharing uses a local file store. That is not durable on Vercel; a hosted deployment needs a real store, and without one sharing stays off.
- Buying intent is almost always "none" so far. That's the honest result, not a bug.

## Launch film

The demo film is rendered from this repository: Playwright drives the production build and records Chrome's screencast, original motion scenes are plain HTML/CSS (`film/scenes.mjs`), and `film/post.py` places the narration, an original score, sound effects, captions and the Powered by Olostep lockup. Narration: Cartesia Sonic 3.5 through Speko. Product scenes replay saved Olostep captures and say so on screen; the opening inbox is illustrative.

## Next

A live search loop with pagination across several queries, a hosted store for proof pages, and per-recipe value estimates checked against a prospect's own numbers.

## Built by

Rashmi Basavaraj ([GitHub](https://github.com/rashmi09-sys)).

Thanks to [Olostep](https://www.olostep.com) for the hackathon, the credits and the [API docs](https://docs.olostep.com).

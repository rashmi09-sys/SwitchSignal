# Submission answers and launch posts

Every number below is reproducible from this repository.

## Project name
SwitchSignal

## Tagline
Prove it before you pitch it.

## Live demo
https://switchsignal.vercel.app (saved demo: real Olostep captures replayed, clearly labelled; no credentials needed)

## What does it do? (short)
SwitchSignal finds companies that might need web data, builds a small useful sample of their actual work with Olostep, verifies every row against its source page, and only then drafts outreach that points to the finished sample. If the sample doesn't hold up, it drafts nothing.

## The problem
Cold outreach for data products all says "we can help". Buyers can't tell who actually can, and the real proof usually arrives only after a sales call most prospects never take.

## How it works
Discover → Research → Build → Verify → Write → Review.
1. **Discover** companies from a plain-English request, a list of websites or CSV, or the saved directory of 172 YC companies. Competitor GitHub issues are a second, complementary channel.
2. **Research** each homepage and decide which sample would matter to that company, or reject it with a reason.
3. **Build** one of three proof types: structured website knowledge, job listings, or a dated price snapshot.
4. **Verify** every row against the page it came from. For knowledge samples, a test answering module answers customer questions only from verified sections and declines what the site never says.
5. **Write** founder-style drafts from verified facts only: 3 subject angles, 4 variations, cold email, LinkedIn connection, LinkedIn message and two follow-ups.
6. **Review**: a person approves. Nothing is ever sent automatically.

## How we used Olostep
| Endpoint | Use | Status in this submission |
|---|---|---|
| `/v1/scrapes` | Homepages, sample pages, GitHub issues | Real responses captured through Olostep's connected tool, replayed through our code |
| `/v1/maps` | Find fact pages on a site (2,439 URLs on the example site) | Connected-tool capture, replayed |
| `/v1/batches` (+ items, retrieve) | Collection at volume | Used through the connected tool; REST orchestration offline-tested |
| `/v1/searches` | Fresh company discovery | REST client implemented and mock-tested; not yet called live |
| `/user/credits/info` | Balance before and after a live run | Implemented; not yet called live from the app |

Our own REST client has not made a live call from this build environment (no key, and the host is blocked here). `npm run live:validate` runs it on a machine with a key.

## Results
- Rezora IO (sells AI calling agents to real-estate businesses): 5 pages of a public brokerage website, used as an illustrative independent example, became **49 verified knowledge sections**; 7 stale ones were left out. The test answering module answered 5 caller questions with quotes and declined the commission question. **8 Olostep credits.**
- 5 YC companies researched end to end: 1 verified relevant proof, 2 partial, 2 rejected before spending.
- Competitor signals: 161 issues listed across 6 competitors and 9 repositories. Stage rules: **15 research needed, 0 opportunity, 0 outreach ready, 146 dismissed**. All 15 re-read: none names a company, 7 name a failing public page to test, 2 mention cost.
- 122 Olostep credits used in total, including 23 lost to duplicate batch submissions, now blocked in code.
- 134 engine tests and 26 browser tests pass; an audit clicked 385 controls across 12 routes with no failures or console errors.

## What is an agent, and what isn't
One orchestrated pipeline decides, per company, whether to continue, which proof to build, when to stop spending and whether outreach is allowed. Research, extraction, verification, the test answering module and outreach validation are deterministic. An optional LLM can choose the recipe and order outreach sentences, and is accepted only when it passes the same checks. The saved demo ran with no LLM.

## Limitations
- Live REST execution not yet run; live discovery and research are mock-tested.
- No competitor-signal author is linked to a company, so no signal is outreach-ready.
- Proof sharing needs a durable store on Vercel; until then sharing stays off.
- Natural-language requests are parsed by rules, not an LLM planner.

## Launch posts

**X / short**
Cold outreach all says "we can help." SwitchSignal does the work first.
It found a voice-AI company, turned 5 public website pages into 49 verified knowledge sections with @Olostep, tested answers against them, and only then wrote the email.
Prove it before you pitch it. https://switchsignal.vercel.app

**LinkedIn**
What if your first message already contained the solution?

For the Olostep Agents at Work hackathon I built SwitchSignal. It discovers companies, builds a small sample of their real work with Olostep, verifies every row against its source, and drafts outreach only from what it verified.

On a real example it turned five pages of a public real-estate website into 49 verified sections for 8 credits, answered five caller questions with sources, and refused the one question the site never answers.

It also rejects a lot: 146 of 161 competitor complaints were dismissed, and zero were forced into leads. Nothing is ever sent automatically.

Demo: https://switchsignal.vercel.app

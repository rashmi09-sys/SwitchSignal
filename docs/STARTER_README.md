# SwitchSignal
**Prove it before you pitch it.** A starter for the Agents at Work hackathon, combining #8 lead discovery and #3 personalized outreach.

## Monday morning acceptance checks
- [ ] Import one prospect or a CSV of domains. Deduplicate and retain the source of each company.
- [ ] Deliver a ranked digest with one useful sample per passing company. Separate technical fit from evidence of buying intent.
- [ ] Show a source, capture date, quality checks and failure reason for every decision. Withhold drafts on failure.
- [ ] Let a teammate download the evidence, reproduce a run and review the draft without sending anything.

## How Olostep fits
| Stage | Endpoint | Status |
|---|---|---|
| Discover documentation pages | [POST /v1/maps](https://www.olostep.com/api-endpoints/maps) | Request preview and live probe |
| Collect source material | [POST /v1/scrapes](https://www.olostep.com/api-endpoints/scrapes) | Request preview and live probe |
| Process the larger queue | [POST /v1/batches](https://www.olostep.com/api-endpoints/batches), poll, list items, retrieve results | Planned |

This revision implements request logging, six site probes plus a directory probe and offline checks. Extraction, discovery, proof pages, drafts and digest delivery remain to build. No live metrics yet.

## First run
Use Node 22 or later. No packages required. Run from this directory.

```sh
node --test test.mjs
node probe.mjs directory 1
node probe.mjs knowledge 1
node probe.mjs jobs 2
node probe.mjs pricing 1
```

Choose site 1 or 2 for each recipe. Preview mode makes no network requests. With OLOSTEP_API_KEY set privately in the environment, append --live to spend credits on that probe. Example with a local .env file, kept out of Git:

```sh
node --env-file=.env probe.mjs knowledge 1 --live
```

Inspect runs/<run-id>/events.jsonl and raw responses locally. Stop on HTTP 402 and confirm the credit allocation. Unknown credit cost is null. Reconcile against account usage for an isolated run before reporting totals. Never publish raw logs, credentials or identifying data.

## Capture before building parsers
1. Preview directory 1, knowledge 1, jobs 1 and pricing 1. Run each once with --live after confirming credit access. Knowledge requests a map and a scrape. The other probes request one scrape each.
2. Keep each printed run directory. Preserve the untouched JSON in runs/ as a private fixture, alongside events.jsonl. Replay it locally when implementing parsers. Never commit raw captures. Only commit sanitized, minimal examples reviewed for sensitive data and reuse permissions.
3. Confirm returned HTML or Markdown is usable. Verify that the directory actually contains 50 unique profile links before relying on it. If truncated, record the count and test a longer render or a second listing before collecting domains. Do not pad the sample.
4. Check currency encoding in the raw capture. Prices accept properly grouped thousands, ungrouped numbers and a narrow correction for Â£. Preserve the original string. Test both storefronts only for parser development. Exclude them from the Monday queue and prospect metrics.
5. Use call(endpoint, undefined, log) for GET polling and call(endpoint, payload, log) for POST. The logger omits query strings. Batch orchestration is still pending.

## Queue selection
For a reproducible prospect-mode benchmark, take the first 50 unique company domains from the [YC AI directory](https://www.ycombinator.com/companies/industry/artificial-intelligence) in displayed order at capture time. Save rank, capture time, directory URL and company profile URL before testing. Skip only missing domains and duplicates, log exclusions and keep failed runs. If fewer qualify, report the actual size. This is a proposed public sample, separate from signups and GitHub leads.

This sample favors knowledge extraction. Report recipe counts separately. Missing relevant listings or products is a skip before execution. A failed extraction after starting a proof run is a failure. A developer test fixture is never prospect evidence.

For #8 use only public Firecrawl GitHub issues. Record issue URL, date, reported symptom and expected output. Reject closed or ambiguous cases for outreach. Require an explicit organization link to associate an account. Test public, reviewed examples only. Never execute submitted code. Label historical reports separately from fresh Olostep observations. A correct sample alone says nothing about willingness to switch.

## Reporting
Count each distinct domain once. Attempted = passed + failed. Total = attempted + skipped. Include failed calls in total spend. Divide known total credits by passes only when cost is complete and passes exceed zero. Rank explicit recent requests for alternatives first, then verified use cases, then review-only cases. Publish aggregate counts and anonymized examples.

See [the three recipes](RECIPES.md). Future recipes include niche search datasets and enriched B2B lead lists.

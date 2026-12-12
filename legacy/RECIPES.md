# Three proof recipes

## Shared contract
Choose a recipe from visible site evidence. If there is no clear match, skip and explain. A model may select the recipe and draft from verified fields. It cannot invent rows or decide pass/fail.

The probe collects raw input. The next implementation step is a parser for each recipe. Pass each parser's rows and a Map keyed by source URL with values {text,date} to check(recipe,rows,sources). Use the actual UTC capture time. Require three distinct rows, every required value grounded, no placeholders and zero missing sources. For pricing, each source must also carry cards, an array of {product, raw} parsed independently from individual DOM cards. Never derive cards from candidate rows. The checker requires exactly one matching card per product and the identical raw price. Knowledge and job text checks still require parser-level scoping.

## 1 · Knowledge for AI agents
**Probes** · LangChain docs and AI SDK docs. These are candidate sites, untested live.

1. Map the entry URL with top_n 12. Keep same-site public documentation articles. Exclude navigation, search pages and duplicate canonical URLs.
2. Scrape the entry point to inspect output. For the full recipe fetch up to five distinct article pages as Markdown. For bulk runs use the batch flow below.
3. Extract one heading and a contiguous passage of at least 80 characters from each article body. Remove repeated navigation before choosing passages.

**Row** · url, title, excerpt. Export JSON with provenance. Reject duplicate pages or boilerplate. Show a source-linked answer excerpt in the proof page.

## 2 · Structured jobs for recruiting
**Probes** · Spotify on Lever and Anthropic on Greenhouse.

1. Scrape the public board as HTML and Markdown. Parse job links scoped to each listing. Resolve relative paths against the board.
2. Fetch up to five public detail pages. Parse JobPosting JSON-LD first, then a provider-specific heading and location block. If remote eligibility is unclear, leave it unresolved.
3. Keep one role per canonical job URL. Exclude closed roles and application forms.

**Row** · url, title, location. Export CSV. Reject any missing field. Show an example role and its exact location.

## 3 · Product prices for e-commerce intelligence
**Probes** · Books to Scrape and Web Scraper's laptop test catalog. Both are test storefronts. Label them as such in any demo.

1. Scrape catalog HTML. Parse each product card separately. Select up to five cards with a product name and one unambiguous current price.
2. Use the catalog URL as the evidence key. Keep product name, exact displayed price, currency marker and parsed decimal together. Reject price ranges, conflicting sale prices and unsupported formats.
3. Check the product and raw amount within the same card. Deduplicate by URL and product. Preserve $ as displayed without inferring a country.

**Row** · url, product, raw, currency, amount. Export a dated CSV snapshot. A single capture cannot establish a price change.

## Batch and delivery
For larger runs submit items with custom_id and url to /v1/batches. Poll GET /v1/batches/{id} with a bounded timeout. Page through /items, join by custom_id and fetch each retrieve_id through /v1/retrieve. Record missing results as failures. Route every new HTTP operation through the logger, passing undefined as the body for GET.

Pass → create an unlisted proof page with a random token, source dates, sample, download, checks and a reproducible request using an environment variable. Remove personal names, handles, secrets and private links. Require review before sharing. Draft one sentence about the actual sample and one relevant question.

Fail → show “No proof, no pitch” with the exact failed check. Do not generate outreach. Test one deliberately incomplete fixture per recipe and label it as synthetic.

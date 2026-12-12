# Backend contract for the Phase 2 frontend

All types live in `src/types/index.ts`. Request schemas, response views and mappers live in `src/lib/api/contracts.ts`; views strip request bodies, raw captures and ledger events. The engine is framework-free; Next.js route handlers should be thin wrappers over these functions. Nothing below is implemented as HTTP yet.

| Route | Method | Engine call | Returns | Notes |
|---|---|---|---|---|
| `/api/prospects` | POST `RunProspectRequest` | `makeProspect` + `runProspect` | `OpportunityView` | Server-side only. One prospect fits in a serverless request (about 7 Olostep calls). |
| `/api/queue/import` | POST CSV body + `source` | `importCsv` | `ImportResult` | Reports duplicates and invalid rows |
| `/api/queue/run` | POST `{ limit }` | `runQueue` | `{ processed, stoppedReason }` | Call repeatedly (cron or client loop); resumable, never one 50-company request |
| `/api/queue` | GET | `rankedQueue` + `queueMetrics` | `QueueView` | Metrics come from stored records only |
| `/api/opportunities/:id` | GET | `store.getOpportunity` | `Opportunity` | Includes history, checks, drafts, explanation |
| `/api/proof/:token/approve` | POST `{ by }` | `approve` | `ProofPage` | Requires an authenticated team member in Phase 2 |
| `/api/proof/:token/revoke` | POST | `revoke` | `ProofPage` | |
| `/proof/:token` | GET (public) | `toPublicProof` | proof content or 404 | Drafts and revoked pages return 404 |
| `/proof/:token/data.json`, `/data.csv` | GET (public) | `exportData` | file | Only when the page is approved. Sanitized and formula-safe |
| `/api/credits` | GET | `client.creditsInfo` + ledger summary | `CreditsView` | |
| `/api/competitors/runs` | POST `RunCompetitorsRequest` | `runModeA` | `CompetitorRunView` | Mode A. About 2 + 2 per issue credits; run as a background job |
| `/api/discovery/yc-oss` | POST `YcOssImportRequest` | scrape tag file + `prospectsFromTag` + queue import | `{ added, skipped }` | Needs one live capture of a tag file first |

Opportunity states: `DISCOVERED → RESEARCHING → RECIPE_SELECTED → PROOF_RUNNING → VERIFIED → READY_FOR_REVIEW`, with exits to `PARTIAL`, `REJECTED`, `INSUFFICIENT_EVIDENCE` and `ERROR`. Illegal transitions throw (`src/lib/qualification/qualify.ts`).

### Phase 2C additions (additive only; no existing field changed or removed)

- `OpportunityView.assessment: OpportunityAssessment | null`: `technicalProof { status, summary }`, `businessRelevance { level, segment, servesVerticals, why, evidence, chosen, alternatives }`, `buyingIntent { level, evidence, note }`. Null for records created before Phase 2C.
- `QueueView.items[].assessment?: { technicalProof, businessRelevance, buyingIntent } | null`: the three levels only, for list badges.
- `CompetitorSignalView.assessment`: the Mode A version of the same three answers.
- New rejection reasons: `needs_customer_sample` (the relevant proof needs a sample site; nothing was spent) and `weak_business_relevance` (the proof worked but is not something the company would care about).
- `RECIPE_SELECTED` can now be the last state of a run when `needs_customer_sample` is set. Show `assessment.businessRelevance.chosen.needs` as the action to take.

### Phase 2D additions (additive only)

- `OpportunityView.proof.illustrative: { business, website, vertical, notice } | null`. When set, show `notice` prominently wherever the sample appears.
- `OpportunityView.proof.agentDemo: { vertical, answers[], unsupported, passed } | null`. Each answer has `question`, `answered`, `answer`, `citations[{ sourceUrl, section, quote }]`, `coverage`, `reason`. Show the declined question next to the answered ones.
- `ProofPage.content.illustrativeNotice?` and `ProofPage.content.agentDemo?`, same shapes.
- New check ids on customer-site proofs: `no_personal_contacts`, `stale_pages_excluded`, `agent_demo`. New dropped-row reasons: `stale`, `personal_data`.
- Knowledge rows from customer sites reuse `KnowledgeRow`: `title` is the section heading, `category` is a topic (`offices`, `service_area`, `programs`, `process`, `client_situations`, `brokerage`, `availability`, `about`).

Show the three answers side by side. **Do not add them into one number**; there is deliberately no combined field. `score.total` remains for display and tie-breaking only; the queue order already reflects eligibility → relevance → technical proof → intent.

The UI should show for each opportunity: why this company, why this problem, why now, what we proved, what is uncertain and the next step (`Opportunity.explanation`), plus every check and every dropped row with its reason.

## Example responses (generated, not hand-written)

`node scripts/build-examples.ts` regenerates every file from saved captures. Each file has a `_meta` block saying whether it is `real-captures` or `synthetic`.

| File | Route it illustrates | Contents |
|---|---|---|
| `docs/examples/real/dashboard.json` | `GET /api/dashboard` (`toDashboardView`) | Prospect outcomes, signal counts by competitor, rejection reasons, credits |
| `docs/examples/real/queue.json` | `GET /api/queue` | Ranked Mode B queue with metrics |
| `docs/examples/real/opportunities.json` | `GET /api/opportunities/:id` | Five real companies: timeline, proof, checks, dropped rows, executions, drafts, explanation |
| `docs/examples/real/rezora-customer-site-opportunity.json` | `GET /api/opportunities/:id` | Rezora IO proven on an illustrative real-estate site: READY_FOR_REVIEW, the three assessments, agent demo |
| `docs/examples/real/rezora-customer-site-dataset.json` | proof data export | All 49 verified sections and the 7 dropped with reasons |
| `docs/examples/real/rezora-customer-site-agent-demo.json` | part of the proof | 5 answered caller questions with citations, 1 declined |
| `docs/examples/real/rezora-customer-site-outreach.json` | part of the opportunity | 4 drafts with their checks. Not sent |
| `docs/examples/real/proof-page-draft.json` | internal proof view (`toProofDraftView`) | The Rezora proof page before approval, with the illustrative notice |
| `docs/examples/real/opportunity-weak-proof.json` | `GET /api/opportunities/:id` | Rezora IO with the weak own-docs proof forced: technical VERIFIED, relevance weak, no outreach |
| `docs/examples/real/competitor-signals.json` | `GET /api/competitors/runs/:id` | All 161 issues with screening reasons, 24 full examinations |
| `docs/examples/real/credits.json` | `GET /api/credits` | Dashboard-confirmed spend with itemized requests |
| `docs/examples/synthetic/*.json` | same shapes | Invented `.test` sites, including a verified jobs and pricing path |

Add to the routes table: `GET /api/dashboard` → `toDashboardView` → `DashboardView`.

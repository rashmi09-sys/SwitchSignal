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

The UI should show for each opportunity: why this company, why this problem, why now, what we proved, what is uncertain and the next step (`Opportunity.explanation`), plus every check and every dropped row with its reason.

## Example responses (generated, not hand-written)

`node scripts/build-examples.ts` regenerates every file from saved captures. Each file has a `_meta` block saying whether it is `real-captures` or `synthetic`.

| File | Route it illustrates | Contents |
|---|---|---|
| `docs/examples/real/dashboard.json` | `GET /api/dashboard` (`toDashboardView`) | Prospect outcomes, signal counts by competitor, rejection reasons, credits |
| `docs/examples/real/queue.json` | `GET /api/queue` | Ranked Mode B queue with metrics |
| `docs/examples/real/opportunities.json` | `GET /api/opportunities/:id` | Five real companies: timeline, proof, checks, dropped rows, executions, drafts, explanation |
| `docs/examples/real/proof-page-draft.json` | internal proof view (`toProofDraftView`) | Rezora IO proof page before approval. Public route is 404 until approved |
| `docs/examples/real/competitor-signals.json` | `GET /api/competitors/runs/:id` | All 161 issues with screening reasons, 24 full examinations |
| `docs/examples/real/credits.json` | `GET /api/credits` | Dashboard-confirmed spend with itemized requests |
| `docs/examples/synthetic/*.json` | same shapes | Invented `.test` sites, including a verified jobs and pricing path |

Add to the routes table: `GET /api/dashboard` → `toDashboardView` → `DashboardView`.

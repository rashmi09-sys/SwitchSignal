# Backend contract for the Phase 2 frontend

All types live in `src/types/index.ts`. The engine is framework-free; Next.js route handlers should be thin wrappers over these functions. Nothing below is implemented as HTTP yet.

| Route | Method | Engine call | Returns | Notes |
|---|---|---|---|---|
| `/api/prospects` | POST `{ url }` | `makeProspect` + `runProspect` | `Opportunity` | Server-side only. One prospect fits in a serverless request (about 7 Olostep calls). |
| `/api/queue/import` | POST CSV body + `source` | `importCsv` | `ImportResult` | Reports duplicates and invalid rows |
| `/api/queue/run` | POST `{ limit }` | `runQueue` | `{ processed, stoppedReason }` | Call repeatedly (cron or client loop); resumable, never one 50-company request |
| `/api/queue` | GET | `rankedQueue` + `queueMetrics` | `{ metrics: QueueMetrics, ranked: Opportunity[] }` | Metrics come from stored records only |
| `/api/opportunities/:id` | GET | `store.getOpportunity` | `Opportunity` | Includes history, checks, drafts, explanation |
| `/api/proof/:token/approve` | POST `{ by }` | `approve` | `ProofPage` | Requires an authenticated team member in Phase 2 |
| `/api/proof/:token/revoke` | POST | `revoke` | `ProofPage` | |
| `/proof/:token` | GET (public) | `publicView` | `ProofPage` or 404 | Drafts and revoked pages return 404 |
| `/proof/:token/data.json`, `/data.csv` | GET (public) | `exportData` | file | Only when the page is approved. Sanitized and formula-safe |
| `/api/credits` | GET | `client.creditsInfo` + ledger summary | credits | |

Opportunity states: `DISCOVERED → RESEARCHING → RECIPE_SELECTED → PROOF_RUNNING → VERIFIED → READY_FOR_REVIEW`, with exits to `PARTIAL`, `REJECTED`, `INSUFFICIENT_EVIDENCE` and `ERROR`. Illegal transitions throw (`src/lib/qualification/qualify.ts`).

The UI should show for each opportunity: why this company, why this problem, why now, what we proved, what is uncertain and the next step (`Opportunity.explanation`), plus every check and every dropped row with its reason.

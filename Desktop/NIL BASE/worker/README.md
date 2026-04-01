# NIL Base Worker

The worker is a separate Node.js process that handles all async background jobs using pg-boss.

## Why a separate process?
- AI extraction and packet summary cannot run inside a Next.js request/response cycle.
- pg-boss stores jobs in the same PostgreSQL database — no extra Redis broker needed.
- The worker has access to AI API keys that the web process must not have.

## Active job handlers (pilot build)

Only these two handlers are registered in `worker/index.ts`:

| Job name | Handler file | Trigger |
|---|---|---|
| `document.extract` | `handlers/document-extract.ts` | Document uploaded to a deal |
| `packet.ai-summary` | `handlers/packet-ai-summary.ts` | Packet generated (AI summary draft) |

## Not yet implemented (out of scope for pilot)

The following jobs are referenced in plans but are **not registered** in the current worker. They will not be processed:

| Job name | Status |
|---|---|
| `packet.generate-pdf` | Not implemented — export is JSON data file in this build |
| `export.generate-csv` | Not implemented — audit CSV export runs synchronously in the service layer |
| `notification.send-email` | Not implemented — in-app notifications are active; email delivery is not |

## Running locally
```bash
npm run worker
```
The worker connects to the same `DATABASE_URL` as the web process.
The worker script loads local variables from `.env.local` when present via
`scripts/run-with-optional-local-env.mjs` and otherwise uses runtime environment variables.

## Handler structure
Each handler file exports a single typed function:
```ts
export async function handle(job: Job<JobPayload>): Promise<void>
```
Handlers must not throw — log errors and allow pg-boss to retry via its retry policy.

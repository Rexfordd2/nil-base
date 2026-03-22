# NIL Base Worker

The worker is a separate Node.js process that handles all async background jobs using pg-boss.

## Why a separate process?
- AI extraction, PDF generation, and email dispatch cannot run inside a Next.js request/response cycle.
- pg-boss stores jobs in the same PostgreSQL database — no extra Redis broker needed.
- The worker has access to AI API keys that the web process must not have.

## Job types (Phase 4+)
| Job name | Handler file | Trigger |
|---|---|---|
| `document.extract` | `handlers/document-extract.ts` | Document uploaded |
| `packet.generate-pdf` | `handlers/packet-generate-pdf.ts` | Packet generated |
| `export.generate-csv` | `handlers/export-generate-csv.ts` | Export requested |
| `notification.send-email` | `handlers/notification-send-email.ts` | Status change, task assigned |

## Running locally
```bash
npm run worker
```
The worker connects to the same `DATABASE_URL` as the web process.

## Handler structure
Each handler file exports a single typed function:
```ts
export async function handle(job: Job<JobPayload>): Promise<void>
```
Handlers must not throw — log errors and allow pg-boss to retry via its retry policy.

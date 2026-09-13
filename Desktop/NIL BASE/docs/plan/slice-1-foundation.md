# Slice 1 foundation — implementation checkpoint

**Working directory:** `C:\Users\13109\Desktop\NIL BASE`  
**Git root:** `C:\Users\13109` (home directory; do not commit it)  
**Local review branch:** `cursor/foundation-recovery-20260912`

Preserve unrelated local work (demo mode, Vercel demo, UI, Alumni Network v2, both alumni migrations, and the intentional `app-shell.tsx` / `operator-sidebar.tsx` MobileNav + clearance navigation). Do not reapply the alumni patch.

## Delivery semantics

Background work is **at-least-once**. Duplicate pg-boss delivery is expected. Consumers use an atomic `WorkerJobClaim` unique on `(organizationId, jobName, entityId)` plus persisting the business effect, completing the claim, and writing the completed audit in one transaction.

External side effects that cannot be made idempotent:

- S3 download of source bytes
- LLM calls (extra tokens/cost on retry)
- pg-boss job rows themselves

Those retries must not create conflicting extraction results, duplicate packet summaries, or a second `ai.extraction.completed` / `ai.summary.completed` audit.

## Clerk revocation path

1. Clerk membership change (delete in Dashboard/API, or authorized snapshot without the grant).
2. Delivery: signed webhook persisted as `ClerkWebhookReceipt` then processed, **or** worker recovery of `RECEIVED` / expired `PROCESSING` / retryable `FAILED` every **5s**, **or** `reconcileMembershipsFromAuthoritativeSnapshot`.
3. Local membership row deleted and a `MembershipRevocation` watermark written (`revokedAt`, source `WEBHOOK` or `RECONCILE`).
4. `requireOrgMembership` denies org access. A leftover Clerk JWT may keep browser chrome signed in until session refresh; server mutations must not treat that cookie as a grant.

Retry / timing:

- Worker recovery interval: **5s** (`WORKER_RECOVERY_INTERVAL_MS`)
- Clerk receipt lease: **30s** (`CLERK_RECEIPT_LEASE_MS`)
- Clerk max attempts: **8**, then `EXHAUSTED` (HTTP 200). Operator retry: `retryClerkWebhookReceipt`
- Outbox lease: **30s**. Max attempts: **8**, then `FAILED`. Operator retry: `retryFailedOutboxEvent`
- Remaining delay: Clerk session JWT until refresh/expiry

The test that deletes a local membership and expects `ForbiddenError` is necessary but not sufficient. Recovery tests cover RECEIVED-after-restart, delayed/out-of-order events, reconciliation revoke, and an older created event that cannot restore access.

## Mandatory vs nonblocking audit

Repaired (mutation + required audit [+ outbox] in one transaction):

- Deals: create, update, party, deliverable add/update, revision snapshot, status transition (already)
- Review: assign, create/update/resolve/dismiss, AI-created issue
- Documents: request/confirm upload (already), attach to deal
- Packets: generate (already), mark exported
- Portal: task create, evidence submit, approve, reject, mark satisfied
- Exports: packet export request/generated/failed, audit CSV same, download (`writeStrictAudit`)
- Alumni handoff draft (already)
- Workers: extraction/summary completion with claim

Explicitly nonblocking operational telemetry (legacy `createAuditEvent` still swallows):

- `runCompletenessCheck`
- `src/modules/notifications/service.ts`
- `src/modules/orgs/service.ts`
- `src/modules/athletes/service.ts`
- `src/modules/ai-assist/service.ts` suggestion accept/reject

Do **not** claim the global swallowed-audit defect is fixed.

## Additive schema (apply in order)

1. `prisma/migrations/20260327202712_init_postgres_baseline/`
2. `prisma/migrations/20260911220000_alumni_network/`
3. `prisma/migrations/20260912230000_alumni_contact_revisions/`
4. `prisma/migrations/20260912240000_foundation_outbox_clerk/`
5. `prisma/migrations/20260912250000_worker_claims_membership_revocations/`

## Verification database

Known-working disposable instance: PostgreSQL 18, `127.0.0.1:5433`, database `alumni_network_test`. Confirm identity before use. Dedicated `ALUMNI_TEST_DATABASE_URL` only. Do not reset an application database.

Database scenarios: 16 alumni, 13 foundation, 12 recovery (concurrent claim, crash/lease, Clerk duplicate/restart/revocation, deal audit rollback).

CI workflow `.github/workflows/alumni-network.yml` targets PostgreSQL **16**. A local PostgreSQL 18 result is not equivalent unless that workflow actually runs.

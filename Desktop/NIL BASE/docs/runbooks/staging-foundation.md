# Staging foundation — migration, configuration, rollback

**Date:** 2026-09-12  
**Application root:** `C:\Users\13109\Desktop\NIL BASE`

This runbook covers durable audit, outbox, worker claims, Clerk receipts, and Alumni Network **staging** flags only. Production flags stay off.

## Local verification target (not staging)

Known-working disposable database used for proofs:

- PostgreSQL 18
- Listen port `5433`
- Database `alumni_network_test`
- User/password `alumni_test` / `alumni_test`

Do not treat that instance as staging. Do not reset an application database.

CI workflow `.github/workflows/alumni-network.yml` uses PostgreSQL **16**. A local 18 result is not equivalent unless that workflow actually runs.

## Inspect the complete pending migration chain first

Do not assume only the latest directory is pending. Staging may already have the baseline, one or both alumni migrations, and/or the outbox/Clerk migration.

```bash
cd "C:\Users\13109\Desktop\NIL BASE"
npx prisma migrate status
```

Expected additive chain, oldest to newest:

1. `20260327202712_init_postgres_baseline`
2. `20260911220000_alumni_network`
3. `20260912230000_alumni_contact_revisions`
4. `20260912240000_foundation_outbox_clerk`
5. `20260912250000_worker_claims_membership_revocations`

Apply only the migrations `migrate status` reports as pending. `migrate deploy` applies the remainder in order.

## Staging apply (authorized environment only)

Required before any staging command. If any item is missing, stop after local verification. **Do not paste credentials into chat**; use the approved secret mechanism.

Missing until the environment is established:

1. Staging web URL
2. Dedicated staging `DATABASE_URL` with migrate permission (not the local `alumni_network_test` instance)
3. Clerk **test** instance, webhook signing secret, and endpoint pointed at `/api/webhooks/clerk` (raw-body Svix verify)
4. Two authorized synthetic QA organization UUIDs
5. Role accounts in **each** of those orgs: OWNER, ADVISOR, REVIEWER, VIEWER, ATHLETE
6. Worker process that runs the 5s recovery tick (`dispatchDueOutboxEvents` + `recoverClerkWebhookReceipts`)

### Forward (only when the list above exists)

```bash
cd "C:\Users\13109\Desktop\NIL BASE"
npx prisma migrate status
npx prisma migrate deploy
```

Restart the staging worker after deploy so claim recovery and Clerk resume start.

### Feature disabled (required first staging pass)

Alumni Network stays off for all organizations.

```
ALUMNI_NETWORK_ENABLED=false
# ALUMNI_NETWORK_ORG_IDS unset or empty
```

Checks:

- Signed-out: Alumni routes/nav are not offered as a product surface
- Signed-in, not allowlisted: Alumni Network denied
- Non-allowlisted org UUID: denied even if a user guesses the path

### Feature enabled only for two authorized synthetic QA organizations

Set only after the disabled pass is recorded:

```
ALUMNI_NETWORK_ENABLED=true
ALUMNI_NETWORK_ORG_IDS=<qa-org-uuid-1>,<qa-org-uuid-2>
```

Checks:

- Positive alumni workflows in org 1 and org 2
- Role restrictions (VIEWER/ATHLETE cannot perform advisor mutations)
- Cross-organization isolation (org 1 cannot read org 2 supporters/deals/packets)

Do not set these flags in production in this task.

## Clerk revocation path (staging evidence)

Clerk change → webhook delivery or 5s recovery or authorized snapshot reconciliation → local membership delete + revocation watermark → `requireOrgMembership` denial.

- Receipt lease 30s, max 8 attempts, then `EXHAUSTED` (operator `retryClerkWebhookReceipt`)
- Remaining delay: Clerk session JWT until refresh/expiry
- An older `organizationMembership.created` must not restore a revoked grant

## Rollback

Latest additive tables only; do not drop alumni or baseline tables as part of this slice rollback.

```sql
ALTER TABLE "worker_job_claims" DROP CONSTRAINT IF EXISTS "worker_job_claims_organizationId_fkey";
ALTER TABLE "membership_revocations" DROP CONSTRAINT IF EXISTS "membership_revocations_organizationId_fkey";
DROP TABLE IF EXISTS "worker_job_claims";
DROP TABLE IF EXISTS "membership_revocations";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20260912250000_worker_claims_membership_revocations';
```

If `20260912240000_foundation_outbox_clerk` must also come off (only before production activation, and only if staging had just applied it):

```sql
ALTER TABLE "outbox_events" DROP CONSTRAINT IF EXISTS "outbox_events_organizationId_fkey";
DROP TABLE IF EXISTS "outbox_events";
DROP TABLE IF EXISTS "clerk_webhook_receipts";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20260912240000_foundation_outbox_clerk';
```

Then redeploy the previous worker/web revision. In-flight outbox rows would be lost after this drop.

## Signed-in acceptance

Blocked until the staging URL, dedicated database, Clerk test instance, and two-org role accounts exist. Production remains off. Do not publish to GitHub until upload approval exists.

# Gate B production cutover packet

Date: 2026-11-10

This packet records the release-safety review. It does not authorize a production migration, a production deployment, a branch merge, or a change to production secrets.

## Scoreboard

| Check | Result |
| --- | --- |
| Railway backup | Blocked. No Railway login is available, so no backup ID, time, status, or retention could be read |
| Sanitized restore | Blocked. No authorized in-network export exists |
| Production-shaped migrations | Blocked. Production migration history was not read |
| Existing data compatibility | Blocked. Source review only; production rows were not tested |
| Production auth and storage plan | Ready as a plan. Nothing was configured |
| Cutover packet | Ready |
| Public demo | Preserved |
| Gate B | No-go |

## SHAs

| Item | SHA |
| --- | --- |
| Tested application | `1ad8d9cb3733896387d7f9e077c10d1f5a586b82` |
| Acceptance record | `282fb14bf0d03c96514d056737508ec9f575b147` |
| This packet | the commit that adds this file |

The tested Preview is `dpl_2GuSk3wtMxMgRRSZZmmDsm6xPY71` at `https://nil-base-pfi1pfpef-athleteledger.vercel.app`. Hosted Playwright on that deployment was 4 passed and 0 failed. That result used the Neon QA database and fictional records. It is not a production-data rehearsal.

## Production database identity

Verified from the Vercel production environment without opening a database connection:

| Item | Value |
| --- | --- |
| Application variable | `DATABASE_URL` |
| Host | `postgres.railway.internal` |
| Database | `railway` |
| Role | `postgres` |
| TLS mode on that URL | unset |
| Documented Railway project name | `nil-base-production` |
| Reachable from Vercel | No. This hostname is private to Railway |

A second variable, `DATABASE_PUBLIC_URL`, points at the Railway public proxy `crossover.proxy.rlwy.net` and the same database name. The application does not read that variable. It was not contacted. Earlier external attempts to that proxy failed, and this review did not repeat them.

The exact Railway project ID, environment ID, service ID, and volume ID are not visible without a Railway account session. GitHub does not provide a usable Railway token to this machine, and the Railway CLI is not logged in.

Production deployment `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i` is still ready. `https://nilbase.io/demo` returned 200 during this review. `DEMO_MODE` is `true` on Vercel production. `NEXT_PUBLIC_APP_URL` is `https://nil-base.vercel.app`. Production has no Clerk keys and no S3 settings.

## Backup and recovery evidence

No backup could be verified. A row in a dashboard would not be enough by itself: this review would still need a completed status, a creation time, a retention period, and a recovery path that does not overwrite the live volume.

Railway's own volume restore stays inside the same project and environment. It stages a replacement volume and applies only when that service is deployed. That action was not used. Point-in-time recovery can create a sibling database service and leave the source serving, but that new service is billable and was not authorized. A logical `pg_dump` from inside Railway's private network is the export path for an isolated copy.

### Founder action

Open the Railway Postgres service in project `nil-base-production` whose private host is `postgres.railway.internal` and whose database is `railway`. Open its Backups tab. If no backup is completed, create one manual backup. Do not click Restore, and do not deploy a staged volume change. Reply with the backup date stamp, completion status, and whether the schedule is daily, weekly, or monthly. If the workspace cannot create backups, that is a plan limit and needs a separate cost decision.

After a completed backup exists, produce the isolated copy with a read-only `pg_dump` from a shell on Railway's private network, or authorize one point-in-time sibling restore. Do not publish the proxy. Do not send the raw dump to an unrestricted location.

## Sanitized restore

Not run. The raw production dump must stay in restricted storage. A sanitized copy is safe to load only after all of the following are true:

- Person names, emails, phone numbers, dates of birth, addresses, and free-text notes are removed or replaced with fictional values.
- Clerk user IDs and organization IDs are replaced with synthetic IDs, using one replacement per original ID so memberships still join.
- Compensation amounts, payment terms, and document bytes or storage keys are removed.
- Audit payloads are reduced to action, organization, and timestamp.
- Foreign keys still resolve, and every athlete, deal, document, and audit row keeps its organization ID.
- A sample query shows no original email addresses or real names before the copy leaves restricted storage.

Load that copy into a new isolated database. Do not load it into the Neon `qa` branch or database `nil_base_gate_b`. Those hold the hosted-acceptance fixtures.

## Migration rehearsal

The six repository migrations, in order, are:

1. `20260327202712_init_postgres_baseline`
2. `20260911220000_alumni_network`
3. `20260912230000_alumni_contact_revisions`
4. `20260912240000_foundation_outbox_clerk`
5. `20260912250000_worker_claims_membership_revocations`
6. `20261107181500_family_pathway_and_clearance`

Which of these are already recorded in production is unknown. The empty Neon QA database has all six recorded. That run is not production-shaped, and its duration does not count as this rehearsal.

When an isolated copy exists, the only migration command is `prisma migrate deploy` against that copy. Do not run `prisma migrate reset`. Record the start time, finish time, and the `_prisma_migrations` rows afterward.

Source review, not a data test:

- The family migration adds types, tables, indexes, and two guardian columns. It does not change `DealStatus`.
- New guardian columns default to `portalAuthorized = false` and `accessScope = NONE`, so existing guardian rows would not gain portal access.
- New commercial posture rows are not created for old deals. Where the application creates one, the default official outcome is `NOT_RECORDED`.
- Organization foreign keys remain on the new tables.

No production rows, deal states, memberships, guardian grants, or audit history were read. Compatibility stays blocked. No regression suite was run against production-shaped data.

If a rehearsal fails, stop, leave production untouched, and restore the isolated copy from the sanitized dump. Application rollback does not undo a schema change.

## Production Clerk plan

Do this only after a separate founder GO:

- Use a Clerk production instance. Development keys stay on the protected Preview.
- Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` to a `pk_live_` key and `CLERK_SECRET_KEY` to the matching `sk_live_` key, on Vercel production and the Railway worker.
- Choose one canonical host before activation. The live demo is `https://nilbase.io`, the deployment guide names `app.nilbase.com`, and the current production variable is `https://nil-base.vercel.app`.
- Set the Clerk application domain and webhook to that one host. The webhook path is `/api/webhooks/clerk`.
- Store the production `CLERK_WEBHOOK_SECRET` as a server variable.
- Allow only that host in Clerk. Keep organizations, invitations, and MFA.
- Set `DEMO_MODE` to a value other than `true` only on the authenticated production deployment. The current `true` value is what keeps the public demo on its demo routes.

## Production private storage plan

Do this only after a separate founder GO:

- Create a private production bucket. Leave public access off.
- Issue a credential limited to that bucket. For Neon object storage, the scopes are `storage:read` and `storage:write` on the production branch.
- Set `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY` on Vercel production and the Railway worker. Keep them server-side.
- Keep path-style SigV4, which the adapter already enables when `S3_ENDPOINT` is set.
- Allow browser CORS only for the canonical host, and only GET, PUT, and HEAD.
- Do not copy the QA bucket `nil-base-gate-b` or its credential into production.
- Do not put AI provider keys on Vercel. Those stay on the worker.

## Deployment plan

At a later GO, and not before the backup and rehearsal pass:

1. Freeze the candidate SHA.
2. Confirm the production database backup is completed and restorable.
3. Apply the pending migrations to the production database with `prisma migrate deploy`.
4. Set the production Clerk, storage, and database variables listed above. The web `DATABASE_URL` must be a TLS URL the Vercel runtime can open. The worker can keep the private Railway host if production remains on Railway.
5. Deploy that SHA to Vercel production.
6. Confirm `/api/health` reports the database up, a synthetic sign-in works, and `https://nilbase.io/demo` is either intentionally retired or still pointed at the preserved demo deployment.

No step above was performed.

## Application rollback

Redeploy `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i`. That restores the current public demo build. It does not reverse database migrations or restore overwritten files. Leave `DEMO_MODE=true` on that deployment.

## Database recovery

- Preferred: restore a point-in-time sibling or load a logical dump into a new database, verify it, then change the application URL.
- Volume Restore in the Railway dashboard swaps the live service onto an older volume after a deploy. Do not use it as a drill, and do not use it while the current volume is the only copy.
- Wiping the Railway volume also deletes the volume backups stored with it.
- The Neon QA branch is not a production backup.

## Founder GO requirements

All of these are required before Gate B can move from no-go to a founder GO:

1. A completed Railway backup, with its date stamp, status, retention, and a recovery method that does not overwrite the only live volume.
2. A sanitized restore into an isolated database that is not `nil_base_gate_b`.
3. `prisma migrate deploy` on that copy, with recorded duration and passing checks for deal status, memberships, guardian grants, audit history, and organization isolation.
4. A chosen canonical host.
5. Separate approval to set production Clerk, production private storage, and the production database URL, and to remove demo mode from the authenticated deployment.

Until those exist, do not merge `cursor/gate-b-authenticated-20261107`, promote the Preview, or migrate production.

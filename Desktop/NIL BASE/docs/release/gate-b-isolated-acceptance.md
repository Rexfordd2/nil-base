# Gate B cutover packet

Date: 2026-11-07

Candidate branch: `cursor/gate-b-authenticated-20261107`

Public production remains deployment `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i` on `https://nilbase.io`. This packet does not authorize a production cutover, a production migration, or a production Clerk change.

## Scoreboard

| Check | Result |
| --- | --- |
| Source committed and pushed | Recorded with the commit that adds this packet |
| Storage outage regression | Pass |
| Hosted QA PostgreSQL | Blocked |
| Hosted private storage | Blocked |
| Clerk development auth | Pass locally. Hosted preview sign-in is blocked until the preview can reach an isolated database |
| Athlete and guardian journey | Pass on the isolated local database. Not rebuilt in this pass |
| Professional deal journey | Pass on the isolated local database. Not rebuilt in this pass |
| Hosted authenticated Playwright | 0 passed / 0 failed / blocked |
| Two-organization isolation | Pass on the isolated local database |
| Railway backup | Owner action |
| Sanitized restore | Blocked |
| Migration rehearsal | Pass on an empty isolated database only. Blocked on a production-shaped copy |
| Public demo | Preserved |
| Gate B | No-go |

## Storage outage regression

A signed upload used to wait indefinitely when object storage accepted the connection and never answered. The pending document row then stayed unresolved.

The upload now stops after 8 seconds. A direct run of that helper against a server that accepts and never answers failed with `TimeoutError` at 8,067 ms. A refused connection fails in under 1.5 seconds. In both cases the caller abandons the pending row.

PostgreSQL coverage on local `alumni_network_test` confirmed:

- The uploader can abandon a pending row.
- A second abandon of the same row is a no-op and writes one audit event, `document.upload.abandoned`.
- Another user cannot abandon that row.
- A pending row older than 15 minutes is removed when the same user requests the next upload.
- The deal status is unchanged.

The user-facing message is: "The file was not stored. The deal record was not changed."

Stopping the local MinIO container made its health check fail. The container was started again and returned HTTP 200. No genuine athlete file was used.

## Local journeys already accepted

These were proven against `nil_base_gate_b` and were not rebuilt here.

- Organization A created athlete Casey Lane and a proposed deal.
- The date entered as 2010-04-12 displays as Apr 12, 2010.
- The authenticated athlete opened that record. The authorized guardian opened only that athlete. An unauthorized guardian was denied. Organization B received 404 for Organization A's record.
- An advisor stored a fictional text note, a reviewer requested and later resolved a revision, and the application generated packet version 1.
- The authorized download contained the fictional note. An `.exe` upload was rejected.
- Records remained after sign-out and sign-in.

## Hosted QA PostgreSQL

Blocked. No dedicated NIL Base QA database is available.

Vercel Preview and Production both have `DATABASE_URL` aimed at the same Railway private host, `postgres.railway.internal:5432`, database `railway`. That is the production binding. It was not used for QA writes, and the Preview value was not changed.

There is no Neon credential in this environment. Athlete Houze and Athlete Ledger databases were not opened.

A new Railway Postgres service is billable. Railway's published rates are $10 per GB of RAM per month, $20 per vCPU per month, and $0.15 per GB of volume per month, on top of the workspace plan. A small always-on database is several dollars per month and can exceed the plan's included credit. It was not created.

The lowest-cost isolated database is a Neon Free project: $0 per month, with 100 CU-hours, 1 GB of storage, and scale-to-zero. Neon documents that the Free plan does not require a credit card. It was not created because this environment has no Neon account access.

Founder action: in the Neon dashboard, create one Free project named `nil-base-gate-b`, with its own role and database, and add only that connection string to the Vercel project `athleteledger/nil-base`, Preview environment. Do not copy the Railway production URL into Preview.

## Hosted private storage

Blocked. The Vercel project has no `S3_BUCKET`, `S3_ENDPOINT`, or storage key in Preview or Production. The local MinIO bucket is not reachable from Vercel.

Cloudflare R2 is private by default. Its published free allowance is 10 GB-month, 1 million Class A operations, and 10 million Class B operations per month, with no egress fee. A synthetic QA bucket fits inside that allowance. No R2 account is authorized in this environment, so no bucket was created. Railway object storage is $0.015 per GB-month and was not created.

Founder action: in Cloudflare R2, create a private bucket `nil-base-gate-b` with public access left off, create a token limited to that bucket, and add `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY` to Vercel Preview only.

## Railway production backup

Owner action. The public Railway address previously returned `ECONNRESET`. It was not retried. The private host `postgres.railway.internal` is not reachable from this machine, and the Railway CLI is not installed or authenticated here.

No backup was taken. No production schema change was made. No production credential was printed. `prisma migrate reset` was not run.

Founder action: in the Railway dashboard, open the production Postgres service and create a provider backup, or run a read-only export from a shell inside that Railway private network. Restore it only into a new isolated database, remove personal information there, and then the existing six migrations can be rehearsed on that copy.

## Migration rehearsal

The six existing migrations were previously applied to empty `nil_base_gate_b`. A second apply reported nothing pending. That is the only rehearsal. It does not prove existing production rows, deal statuses, or audit history survive.

Rollback of the application deployment does not undo a schema migration. Forward recovery is a restore from the Railway backup taken before any production migrate. Do not run `prisma migrate reset` on production.

## Production authentication still required later

- Keep development Clerk instance `ins_3BQ3Xx6bpaBFuyHE3viUNmFNoEV` on local and Preview testing only.
- Add the Preview host as a development redirect before hosted sign-in.
- Do not place production Clerk keys on `nilbase.io` under this packet.
- Preview deployment `dpl_CH7dyS8wHvvTHUTrHdNwatX5ApPo` remains the earlier protected build from `a5ab9e0`. It is not this candidate, and it is not aliased to `nilbase.io`.

## Recovery

- Application: redeploy `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i` or the current public demo commit. That does not reverse database migrations.
- Database: restore the Railway backup into a new database, confirm organization isolation and deal statuses, then point the application at the restored database.
- Documents: a pending upload that never lands is abandoned by the uploader or expires after 15 minutes. Confirmed objects stay in the private bucket until an authorized delete.

## Explicit approval still required

Do not merge this branch to production, apply production migrations, activate production Clerk, or change `nilbase.io` from this packet.

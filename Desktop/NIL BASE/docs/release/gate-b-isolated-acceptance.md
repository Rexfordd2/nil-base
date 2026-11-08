# Gate B cutover packet

Date: 2026-11-07

Deployed application SHA: `bd285c6258b7441ec6326c08a41f1e6469ea417a`

This packet does not authorize a production cutover.

## Scoreboard

| Check | Result |
| --- | --- |
| Source SHA | `bd285c6258b7441ec6326c08a41f1e6469ea417a` on `cursor/gate-b-authenticated-20261107` |
| Preview | `dpl_F7Ap1s5UqtTMSE7LZ56rzFTiSv5D` at `https://nil-base-h2b2j8fa7-athleteledger.vercel.app` |
| Neon connection | Pass. Pooled TLS connection to `nil_base_gate_b` on project `lingering-snow-20401402`, branch `qa` |
| Six QA migrations | Pass |
| PostgreSQL persistence | Pass. Insert, read, update, rollback, and reconnect on the Neon QA database |
| Clerk development auth | Pass on the protected Preview |
| Athlete and guardian journey | Pass on the hosted Preview |
| Professional deal journey | Deal, review request, and failed-closed upload passed. Packet and download are blocked without private storage |
| Private storage | Blocked. Cloudflare R2 is not enabled on the authorized account |
| Document outage recovery | Pass. An upload with no reachable bucket stopped and left no document row |
| Two-organization isolation | Pass on the hosted Preview |
| Hosted Playwright | 4 passed, 0 failed, 0 blocked after the mobile locator correction |
| Railway backup | Owner action |
| Sanitized migration rehearsal | Blocked until a production backup exists |
| Public demo | Preserved on `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i` |
| Gate B | No-go |

## What was verified

The Preview `DATABASE_URL` is the dedicated Neon database `nil_base_gate_b`, user `nil_base_qa_owner`, host `ep-gentle-sound-bb6729ge-pooler.c-15.us-east-1.aws.neon.tech`, with `sslmode=require`. It is not the Railway production host. Production `DATABASE_URL` was not changed.

Migrations were applied with the direct Neon connection. The running Preview uses the pooled connection. `prisma migrate deploy` recorded all six migrations, including `20261107181500_family_pathway_and_clearance`. A second status check showed nothing pending. A transaction that inserted a deal and then threw left no row. A saved date of birth `2010-04-12` was read back as that calendar day. Organization B could not read Organization A's deal by id.

`GET /api/health` on the Preview returned `{"status":"ok","db":"up"}`. `DEMO_MODE` is not set on Preview. The deployment target is not production.

Hosted Playwright signed in through Clerk development tickets and completed:

- Organization A owner created Casey Lane and the deal Fieldnote camp appearance.
- The profile shows Apr 12, 2010.
- The athlete opened the portal. The authorized guardian opened only that athlete. An unauthorized guardian was denied. Organization B received 404.
- The advisor moved the deal to In Review. The reviewer added `NEED_APPEARANCE_NOTE`.
- The upload attempt reported that the file was not stored and the deal status stayed In Review.
- A phone-sized viewport and keyboard focus reached the deal heading.

The one failed hosted assertion was a locator that matched the deal title three times. The corrected heading check passed on the same deployment.

## Still blocked

Cloudflare account `f484fa199f4b19ae0aa2fe29f35c6e34` is signed in, but R2 is not enabled. `wrangler r2 bucket list` returned code 10042. No bucket was created. The Preview has inert storage settings so the app can boot. They do not point at a real bucket.

Railway CLI is not authenticated. The public Railway address was not retried. No production backup or sanitized restore exists. The empty-database migration is the only rehearsal. Do not run `prisma migrate reset` on production.

## Founder actions

1. In the Cloudflare dashboard, enable R2, create a private bucket named `nil-base-gate-b` with public access left off, and add a token limited to that bucket to the Vercel project `athleteledger/nil-base`, Preview only. The published allowance is $0 within 10 GB per month.
2. In the Railway dashboard, open the production Postgres service and create a provider backup, or run a read-only export from inside Railway's private network. Restore it only into a new isolated database and remove personal information before any migration rehearsal.

## Recovery

- Application: redeploy `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i`. That does not reverse schema changes.
- QA database: it is the Neon branch `qa` on project `lingering-snow-20401402`. It is not production.
- Production database: restore the Railway backup into a new database, then point the application at it. Application rollback does not undo migrations.

Do not merge this branch to production, activate production Clerk, or change `nilbase.io` from this packet.

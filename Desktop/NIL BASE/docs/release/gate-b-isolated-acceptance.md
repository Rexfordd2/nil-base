# Gate B isolated acceptance

Date: 2026-11-07

Application under test: `a5ab9e09ca0e317ad94e6de4f32969ebca6f42fe`

This document records isolated verification. It does not authorize a production cutover.

## Scoreboard

| Check | Result |
| --- | --- |
| Public demo | Preserved |
| Real Clerk authentication | Pass on the local development instance |
| PostgreSQL persistence | Pass on the isolated local database |
| Athlete and parent journey | Blocked |
| Professional deal journey | Blocked |
| Tenant and guardian isolation | Blocked |
| Private document storage | Blocked |
| Hosted Playwright | 5 passed, 0 failed, against `https://nilbase.io` |
| Production migration plan | Blocked |
| Gate B | No-go |

## What stayed live

Production remains deployment `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i` on `https://nilbase.io`.

This session checked the public domain without a bypass:

- `GET /` returned 307 to `/demo`.
- `GET /demo` returned 200.

No production database migration, production authentication change, or domain assignment was made. The previous rollback deployment `dpl_c9YDWNRA9MqCLUDAZHQx7oxzJ7AS` was not changed.

## Environment bindings

No secret values are recorded here. Athlete Houze and Vanta Clerk credentials were not used.

| Variable | Intended environment | Present | Required by |
| --- | --- | --- | --- |
| `DEMO_MODE` | Public production demo | Set true on the live deployment | Demo middleware and root route |
| `NEXT_PUBLIC_APP_URL` | Production and preview | Present on the Vercel project | Application links |
| `DATABASE_URL` | Production PostgreSQL | Railway private host is configured on the Vercel project. The live demo process uses an unreachable local placeholder, so it does not query production. | Prisma |
| `DATABASE_PUBLIC_URL` | Read-only inspection from outside Railway | Present. Connection attempts returned `ECONNRESET`. | Backup and migration inspection |
| `CLERK_SECRET_KEY` | Authenticated app | Present only in the local NIL Base development file. Not configured on the Vercel project. Development instance `ins_3BQ3Xx6bpaBFuyHE3viUNmFNoEV`. | Clerk server auth |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Authenticated app | Present locally as a development publishable key. Not configured on the Vercel project. | Clerk browser auth |
| `CLERK_WEBHOOK_SECRET` | Authenticated app | Local value is a placeholder, not a live webhook secret. | Clerk webhooks |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Private documents | Local development names point at `localhost:9000`, which is not listening. No NIL Base storage credentials are on the Vercel project. | Document storage |
| pg-boss worker | Background jobs | Code and migrations exist. No hosted test worker was running. | Extraction and outbox jobs |

The protected preview `dpl_CH7dyS8wHvvTHUTrHdNwatX5ApPo` is `https://nil-base-g6fp4mswb-athleteledger.vercel.app`. It was built from `a5ab9e0` with deploy-time development Clerk keys, local storage placeholders, and a database URL aimed at an unreachable local port. It is not aliased to `nilbase.io`. With real authentication enabled, `/` and `/demo` returned 200 behind Vercel access protection. `/api/health` returned 503 because that preview cannot reach a database.

## Isolated database

Local PostgreSQL 18 on port 5433, database `nil_base_gate_b`, was empty before the six existing migrations were applied:

- `20260327202712_init_postgres_baseline`
- `20260911220000_alumni_network`
- `20260912230000_alumni_contact_revisions`
- `20260912240000_foundation_outbox_clerk`
- `20260912250000_worker_claims_membership_revocations`
- `20261107181500_family_pathway_and_clearance`

A second migrate attempt reported no pending migrations. Production was not migrated. A production backup was not taken because the public Railway address reset the connection and the private Railway host is not reachable from this machine. No sanitized production copy exists.

After the browser session, the isolated database contained two organizations, one athlete, one deal still in `DRAFT`, and audit events for organization creation, membership, athlete creation, deal creation, and completeness checks.

## Authenticated browser evidence

Two existing synthetic Clerk users signed in through real sign-in tokens. No identity was mocked.

- QA Owner 1 created Gate B Organization A, athlete Casey Lane, and the deal Harbor Thread appearance.
- The deal page listed missing information: a date, deliverables, and supporting documents. The status stayed Draft. The activity timeline recorded the opening.
- QA Owner 1 signed out and signed back in. The same deal, status, missing information, and timeline were still there.
- QA Owner 2 created Gate B Organization B. Organization B's athlete list was empty. Opening Organization A's deal URL returned 404 and did not show the deal title.

Creating an additional Clerk user returned HTTP 422 with `form_data_missing`. The ten existing synthetic QA users were reused. A date entered as 2010-04-12 displayed as Apr 11, 2010.

## Hosted Playwright

`tests/e2e/demo.spec.ts` was run against `https://nilbase.io` with no protection-bypass header. All 5 tests passed in 10.1 seconds: root route, main journey, keyboard and phone layout, three fictional scenarios, and closed private routes.

The Gate B preview was not given a new authenticated Playwright run. It has no reachable database, so those tests would not exercise saved records.

## What remains blocked

- The athlete did not complete the portal journey, and no guardian session was exercised in the browser. Database tests cover guardian rules with mocked identities. That does not satisfy the required real-session proof.
- The reviewer, advisor, and athlete are not members of Organization A, so the revision, evidence, resolution, and packet sequence was not completed.
- Private document upload was not proven. Nothing is listening on the local storage port, and no hosted NIL Base bucket exists.
- Hosted preview persistence is blocked. Vercel cannot use the local database, and the production database must not be attached to the preview.
- Worker failure and AI failure were not exercised against this deal. Email, payments, e-signature, and NIL Go stayed disabled.
- Production migration history was not read. Applying migrations to an empty database does not prove they are safe for existing production rows.

## Human action required

Do not approve a production cutover from this packet.

1. Take a read-only backup from inside the Railway network, or restore a reachable read-only path. Then restore a sanitized copy into an isolated database that the preview can reach. Do not point the preview at production.
2. Provision NIL Base private object storage. Do not copy credentials from another product.
3. Keep the development Clerk instance on preview and test only. Production Clerk credentials are not configured and were not created here.
4. After those resources exist, add the reviewer and athlete to Organization A through the product's invite flow and finish the guardian, document, packet, and worker checks in real browser sessions.
5. Leave `https://nilbase.io` on the current public demo until a separate founder approval covers the backup, migration dry run, and rollback limits. Application rollback does not reverse database migrations.

# Gate B cutover packet

Date: 2026-11-08

Deployed application SHA: `1ad8d9cb3733896387d7f9e077c10d1f5a586b82`

This packet does not authorize a production cutover.

## Scoreboard

| Check | Result |
| --- | --- |
| Preview | `dpl_2GuSk3wtMxMgRRSZZmmDsm6xPY71` at `https://nil-base-pfi1pfpef-athleteledger.vercel.app` |
| Neon database | Pass. TLS connection to `nil_base_gate_b` on project `lingering-snow-20401402`, branch `qa` |
| Neon private storage | Pass. Bucket `nil-base-gate-b` on the branch storage endpoint. Anonymous read returned 403 |
| Professional deal and packet | Pass on the hosted Preview |
| Guardian and organization isolation | Pass |
| Hosted Playwright | 4 passed, 0 failed |
| Railway backup | Owner action |
| Sanitized migration rehearsal | Blocked until a production backup exists |
| Public demo | Preserved on `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i` |
| Gate B cutover | No-go |

## Storage

The existing branch credential named “Default object storage credential” already had `storage:read` and `storage:write`. No new credential was created. Its access key and secret were stored on the Vercel Preview environment only:

- `S3_BUCKET`
- `S3_REGION`
- `S3_ENDPOINT`
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`

The adapter already sends path-style SigV4 requests when `S3_ENDPOINT` is set. A presigned browser-style PUT to the Neon endpoint returned 200. Bucket CORS allows `https://*.vercel.app` for GET, PUT, and HEAD. It does not allow public object reads. Production environment variables were not changed.

## Hosted journey

`GET /api/health` returned `{"status":"ok","db":"up"}`. Clerk development keys signed in on the protected Preview. The hosted Playwright run then completed:

- Casey Lane remained April 12, 2010.
- The athlete, authorized guardian, and unauthorized guardian behaved as before.
- Organization B received 404 for Organization A's deal, including after the private document existed.
- An executable upload was rejected before storage.
- One stalled upload stopped with the deal unchanged, and the next upload stored the fictional note.
- The reviewer downloaded that note from the private bucket and resolved `NEED_APPEARANCE_NOTE`.
- Packet version 1 was generated with one document included.

## Still outstanding

Railway CLI is not authenticated. No production backup or sanitized restore exists. Do not use the public Railway address. Do not run `prisma migrate reset` on production.

## Founder action

In the Railway dashboard, open the NIL Base production Postgres service and create a provider backup. Restore it only into a new isolated database, remove personal information, and then the six migrations can be rehearsed. Production Clerk, production storage, and a production migration remain separate approvals.

## Recovery

- Application: redeploy `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i`.
- QA database and bucket: Neon project `lingering-snow-20401402`, branch `qa`. They are not production.
- Production database: restore the Railway backup into a new database, then point the application at it.

Do not merge this branch, activate production Clerk, or change `nilbase.io` from this packet.

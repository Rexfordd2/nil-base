# Functional demo release packet — November 7, 2026

This packet records what was verified. It does not approve a production deploy, a production migration, or a change to `https://nilbase.io`.

## Source

- Repository: private `Rexfordd2/nil-base`
- Git root on this machine: the user home directory. The application is the subtree `Desktop/NIL BASE`.
- Branch: `cursor/functional-demo-20261107`
- Hosted and tested application SHA: `fb91086e0bc4175e6a772ee35867b0475f7d04b2`
- Evidence commit `11c43d9aeb066bdb064e0ab36f53506f2dc97c94` records the Playwright assertions and the first copy of this packet. It was not deployed. The Preview under test remains the SHA above.
- Feature commit: `433329e373d8becd6ea19040ccfabbb585e32399`
- Earlier candidate: `031d5e58ddbb77eb65fafc7800b78b448cfb3245` (pushed, then superseded by the build fixes)
- Build-fix commits on top of the candidate:
  - `ddb3a49c8b2d164efd6ed0a83a5113567d4fbbf9` — public demo can build without production Clerk or storage credentials
  - `fb91086e0bc4175e6a772ee35867b0475f7d04b2` — `prisma generate` runs during the Vercel build
- The local worktree still has unrelated uncommitted edits. Those files were not pushed and were not deployed.
- No `.env`, credential file, or private athlete export is in the branch. Committed env files are examples. The only AWS-looking key in tests is the public `AKIAIOSFODNN7EXAMPLE` sample.

## Preview deployment

- Project: `nil-base` (`prj_KHytDjCihCLqqqpz0E82GATnvQP5`), team `athleteledger` (`team_3afvMrd9BHXAk9ULFIuSRIfo`)
- Source: a git archive of `Desktop/NIL BASE` at `fb91086e0bc4175e6a772ee35867b0475f7d04b2`, extracted outside the home git root and uploaded as 380 files. Parent-workspace files, `node_modules`, and env files were not uploaded.
- Deployment ID: `dpl_96yC1oq8zumFEr97XKR66C2tcLRn`
- Preview URL: `https://nil-base-arf6rd8na-athleteledger.vercel.app`
- Environment: Preview (`target` is not production)
- Status: READY
- Build: Next.js 15.5.13 compiled, Prisma Client generated, serverless output created
- Protection: Vercel Authentication remains `all_except_custom_domains`. An unauthenticated request to `/demo` returns 302 to Vercel SSO. Hosted tests used a short-lived automation bypass and did not disable protection.
- Preview secrets: `DEMO_MODE=true` plus obvious non-production placeholders for Clerk and S3. Production Clerk, S3, and database values were not copied. The existing Preview `DATABASE_URL` ciphertext is different from Production.
- `nilbase.io` was not assigned. Production deployment `dpl_c9YDWNRA9MqCLUDAZHQx7oxzJ7AS` is still READY and still owns `nilbase.io`.
- Project framework preset was empty and treated the successful Next build as a static `public/` site. It is now `nextjs`. That setting does not replace the current production deployment. The next production build will use the Next.js builder.

The first GitHub-connected deployment of this branch (`dpl_95xgcioAr41vPtMhuhfKvG39sWcv`) built the parent repository root in 0ms and is not this application. The first isolated upload (`dpl` from `031d5e5`) failed because Clerk and S3 variables were required. A later isolated upload compiled Next.js and then failed until `prisma generate` ran in the build.

## Hosted interactive demo

Played in a real browser on the Preview URL, and by Playwright Chromium against that same URL (`PLAYWRIGHT_BASE_URL`, not localhost).

| Check | Result |
| --- | --- |
| No application sign-in on `/demo` once Vercel protection is satisfied | Pass |
| Banner `SIMULATED DEMO — NO REAL DEALS OR OFFICIAL APPROVALS` | Pass |
| California high-school scenario, parent role, guardian task, CIF Southern Section warning | Pass |
| Division I compensation, missing evidence, weekday estimate `2026-11-09`, labeled as not a NIL Go filing | Pass |
| Brand scenario edit, compliance revision request, athlete response, evidence packet, history | Pass |
| Reload keeps the edited demo; reset restores that scenario | Pass |
| Invalid compensation is not treated as zero | Pass |
| Payments copy says NIL Base is not sending money | Pass |
| No requests to deal, athlete, organization, or payment APIs during the journeys | Pass |
| Keyboard activation and a 390px layout | Pass |
| `/dashboard` on this preview | 404 |
| Unauthenticated request without the bypass | 302 to Vercel SSO |

Playwright file `tests/e2e/demo.spec.ts`: 4 passed against the Preview URL after the final assertion fixes. Those assertion fixes do not change the running application.

## PostgreSQL integration

Target: a new local database `alumni_network_test` on `127.0.0.1:5433`. The previous local database of that name held synthetic QA rows and three migrations that are not in this branch. It was renamed to `alumni_network_test_prior_20261107` and was not modified. Production and the Vercel Preview database were not migrated.

`prisma migrate deploy` applied these six migrations, including `20261107181500_family_pathway_and_clearance`:

1. `20260327202712_init_postgres_baseline`
2. `20260911220000_alumni_network`
3. `20260912230000_alumni_contact_revisions`
4. `20260912240000_foundation_outbox_clerk`
5. `20260912250000_worker_claims_membership_revocations`
6. `20261107181500_family_pathway_and_clearance`

The new migration is additive. It adds enums, two nullable-default columns on `athlete_guardians`, tables `athlete_pathway_profiles` and `deal_commercial_postures`, foreign keys to organizations, athletes, deals, and users, and indexes on organization plus athlete, official outcome, and activity phase. It does not rename deal status values. Existing deal rows remain valid. Rollback of the app does not require dropping the tables. Do not run `prisma migrate reset`. A down migration is required only if the new tables must be removed after confirming they hold no production rows.

`npx vitest run --config vitest.database.config.ts`: 4 files, 47 tests, 0 failures. This includes the existing alumni, foundation, and recovery suites plus `tests/database/family-pathway.test.ts`. Clerk identity was stubbed. Writes and reads used PostgreSQL.

Proved on that database:

1. An athlete pathway row remains after the portal session is cleared and is readable again when the same athlete returns.
2. A guardian with a linked user, `portalAuthorized`, `MINOR_GUARDIAN`, and a minor date of birth can open that athlete. Clearing the date of birth denies access.
3. A guardian row with `portalAuthorized=false` and scope `NONE` is denied.
4. Organization B cannot read Organization A's athlete, deal, or document through organization-scoped queries, and cannot open Organization A's deal analysis.
5. A viewer cannot change deal status. An advisor move from Draft to Review is stored and audited as `deal.status.changed`. A compliance reviewer resolving a risk issue is stored and audited as `risk-issue.resolved`.
6. `OFFICIALLY_CLEARED_VERIFIED` is rejected without a reference, a sufficient evidence note, and an attestation. With those fields, the official outcome is stored separately and the internal deal status stays Review.
7. The existing deal transition still works after the new tables exist.
8. Organization B's download lookup for Organization A's document returns not found. The document remains readable only inside Organization A.

## Other checks on the tested source

- `npx tsc --noEmit --incremental false`: passed after `@/worker/*` was added to `tsconfig.json`.
- ESLint on the demo middleware, layout, demo-mode module, build script, and new tests: passed.
- `npx vitest run`: 43 files, 529 tests, 0 failures. These are not the PostgreSQL evidence above.

## Gate A — public interactive demo

Ready for a founder decision. It can be shown without applying `20261107181500_family_pathway_and_clearance` to production.

The safe shape is the Preview that was tested:

- `DEMO_MODE=true`
- `/demo` and the existing marketing pages are public to the application
- `/dashboard` and other private routes return 404
- Clerk is not initialized
- No production database migration
- No production alias

Do not promote it by merging this branch to `main` unchanged. `main` deploys the whole application, and this branch also contains the authenticated pathway code. A demo-only promotion needs a deployment of this tested build with `DEMO_MODE=true`, or a branch cut from `fb91086e0bc4175e6a772ee35867b0475f7d04b2` that keeps that flag on for production. Authenticated pages must stay closed until Gate B.

## Gate B — real authenticated NIL Base

No-go. Family pathway, guardian permissions, compliance review, and persisted activity stay behind this gate until a founder approves a production migration and rollback.

Still required before any production schema change:

- Repeat the two-organization proof against a copy of production data, not only the empty local database
- Confirm the production `DATABASE_URL` is the intended Railway database and take a backup
- Apply only `prisma migrate deploy` for the six migrations above
- Keep deal status values unchanged
- Roll back the app by redeploying `dpl_c9YDWNRA9MqCLUDAZHQx7oxzJ7AS` if the new server fails
- Drop the new tables only with a reviewed down migration after confirming they contain no production rows

## Founder approval required

Nothing in this packet authorizes:

- merging `cursor/functional-demo-20261107` into `main`
- assigning `nilbase.io` to the preview
- running the new migration on production
- copying production credentials into Preview

The founder approved Gate A on November 7, 2026. The promotion was rolled back. Gate B was not started.

## Production promotion attempt

A clean archive of `fb91086e0bc4175e6a772ee35867b0475f7d04b2` was deployed as production deployment `dpl_BPXExMwmiYvZHUChPiuXWh8SDZnD` without assigning `nilbase.io`. `DEMO_MODE=true`. Clerk and storage used non-production placeholders. The database URL for that deployment could not reach the production database, and no migration was run.

Hosted Playwright on the staged URL, then again on `https://nilbase.io` after promotion: 4 passed. `/demo` showed the simulated banner, the California, Division I, and brand scenarios, and private routes returned 404. The production database was not migrated.

`https://nilbase.io/` then returned HTTP 500. The root page calls Clerk `auth()` before rendering the marketing page, and this demo build does not initialize Clerk. `/demo` and `/product` returned 200. That root failure is a critical regression against the previous site, which redirected `/` to `/demo`.

The previous production deployment `dpl_c9YDWNRA9MqCLUDAZHQx7oxzJ7AS` was promoted back and again owns `nilbase.io`. `https://nilbase.io/` returns 307 to `/demo`, and `/api/health` is the previous mocked demo response. The failed candidate remains available for inspection and is not aliased to the public domain.

The corrected release below is that next attempt.

## Corrected release

Commit `a5ab9e09ca0e317ad94e6de4f32969ebca6f42fe` redirects `/` to `/demo` in demo mode before Clerk, the database, or organization services run. With demo mode off, the previous authenticated home remains in place.

Production deployment `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i` was staged without `nilbase.io`, passed 5 of 5 hosted Playwright tests, and was then promoted. Public checks without a testing bypass:

- `GET https://nilbase.io/` returns 307 to `/demo`
- `GET https://nilbase.io/demo` returns 200
- `/dashboard` returns 404
- No error-level runtime logs and no HTTP 500s were recorded after promotion
- `/api/health` returns 503 because this demo deployment is not connected to the production database

`dpl_c9YDWNRA9MqCLUDAZHQx7oxzJ7AS` remains Ready for rollback. Gate B has not started. A documentation commit after this release does not change the running build.

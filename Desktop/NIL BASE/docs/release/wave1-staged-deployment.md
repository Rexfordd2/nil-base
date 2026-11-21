# Wave 1 — nilbase.io reconciliation and staged deployment

This file records how nilbase.io is served and the procedure for replacing it. It does not authorize a deployment. Nothing here was deployed.

## What serves nilbase.io (checked November 21, 2026)

| Item | Value |
| --- | --- |
| Vercel team / project | `athleteledger` / `nil-base` (`prj_KHytDjCihCLqqqpz0E82GATnvQP5`) |
| Production deployment | `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i` |
| Source commit | `a5ab9e09ca0e317ad94e6de4f32969ebca6f42fe` on `cursor/functional-demo-20261107`, subtree `Desktop/NIL BASE` |
| Framework | Next.js 15.5.13 (affected by published Next.js advisories) |
| Environment | Production target, `DEMO_MODE=true`, non-production placeholders for Clerk and S3, no production database migration |
| How it was deployed | CLI upload of a clean `git archive` of `Desktop/NIL BASE`, staged without the domain, then promoted (see `functional-demo-approval-packet.md`) |
| Fallback deployment | `dpl_c9YDWNRA9MqCLUDAZHQx7oxzJ7AS` (previous production, still Ready) |

Public behavior without a bypass:

- `/` returns 307 to `/demo`.
- `/demo`, `/product`, and `/book-demo` return 200.
- `/dashboard`, `/sign-in`, and `/api/organizations` return a JSON 404 ("This preview serves the public simulated demo only.").
- `/api/health` returns 503 (not connected to the production database).
- The CDN cache age on `/demo` matches the November 7 promotion.

## Why the Vercel status fails on every commit

The GitHub integration is not how production is built. Each push makes Vercel build the repository root, and the root contains only `Desktop/`. The project has no Root Directory pointing at `Desktop/NIL BASE`. Before November 7 the framework preset was empty, so root builds "succeeded" as an empty static site (for example `main` `7ff33b5`, completed in 5 seconds). On November 7 the preset was set to `nextjs`. Since then every Git deployment fails within about 3 seconds, before any install or build, because no Next.js app exists at the root:

| Commit | Deployment | Result |
| --- | --- | --- |
| `a5ab9e0` (the code now in production) | `dpl_CwVyGA8CSw8qQ28RsbZZoQ2yLtMh` | failed in 3 s |
| `8bef3f8` (branch head, docs only) | `dpl_GDZMVZZfERv2WJpY4B4jtNGmDnTb` | failed in 2 s |
| `e04a404` (PR #1) | `dpl_EQXo9PWzhACzEJ2NvNzSAfFxXitg` | failed in 3 s |

The failure is independent of the code, so it says nothing about PR #1 or PR #2. Build logs (`npx vercel inspect <dpl> --logs`) need a Vercel token that this review did not have. Confirm the exact message there before changing any setting.

**Do not "fix" this by setting Root Directory yet.** If `main` is the production branch, a correct Root Directory would make the next push to `main` build the full authenticated application and promote it to nilbase.io automatically. Today that push fails harmlessly. Change the Root Directory only together with one of:

- disabling automatic production deployments from Git, or
- pointing the production branch at a demo-only branch.

Either needs separate owner approval.

## Candidate

- Branch `cursor/wave1-public-actions-return-nav-03a2` (PR #1), which merges PR #2 (Next.js 15.5.29).
- Application changes compared with production: browser navigations to private routes get an HTML "not part of the public demo" page instead of raw JSON (API and RSC requests keep the JSON 404), demo-mode Book Demo and private-beta actions, an Athlete Houze return bar, and Next.js 15.5.29.
- No schema, migration, Clerk, storage, or payment change.

## Staged procedure (only after written founder approval)

1. Record the candidate SHA: `git rev-parse origin/cursor/wave1-public-actions-return-nav-03a2`. It must equal the reviewed PR #1 head.
2. Export a clean tree. Do not upload the parent workspace, `node_modules`, or env files.

   ```bash
   SHA=<candidate sha>
   OUT=/tmp/nilbase-$SHA && mkdir -p "$OUT"
   git archive "$SHA" "Desktop/NIL BASE" | tar -x -C "$OUT" --strip-components=2
   ```

3. Run the local gates in `$OUT`:
   - `npm ci`
   - `npx prisma generate`
   - `npm run typecheck`
   - `SKIP_ENV_VALIDATION=1 DEMO_MODE=true npm run lint`
   - `npm test`
   - `npm run build` with `DEMO_MODE=true` and placeholder Clerk/S3/database values
4. Confirm Production env on the project (read only) still has `DEMO_MODE=true` and placeholders: `vercel env ls production`. Do not copy production Clerk, S3, or database credentials. Do not run `prisma migrate`.
5. Stage without the domain, from `$OUT` linked to `athleteledger/nil-base`: `vercel deploy --prod --skip-domain`. Record the new `dpl_…` id and URL.
6. Run hosted acceptance on the staged URL. Use the automation bypass header; do not disable protection.
   - `CI=1 PLAYWRIGHT_BASE_URL=<staged url> VERCEL_AUTOMATION_BYPASS_SECRET=… npx playwright test tests/e2e/demo.spec.ts`. All 5 must pass.
   - `/` returns 307 to `/demo`, and `/demo` shows `SIMULATED DEMO — NO REAL DEALS OR OFFICIAL APPROVALS`.
   - `/book-demo` shows demo-mode actions only, with no live booking or organization creation.
   - `/dashboard`, `/sign-in`, and `/admin` return 404 HTML to browsers. `/api/organizations` and `/api/deals` return a JSON 404.
   - The demo journeys make no requests to deal, athlete, organization, payment, or NIL Go APIs (asserted by the spec).
   - Runtime logs show no error-level entries or 500s.
7. Promote: `vercel promote <new dpl id>`. Repeat the step 6 checks against `https://nilbase.io` without a bypass.
8. Roll back if any check fails: `vercel promote dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i`. The earlier fallback is `dpl_c9YDWNRA9MqCLUDAZHQx7oxzJ7AS`.

## Not allowed by this procedure

- Merging PR #1 or this branch into `main`.
- Changing the Vercel Root Directory, production branch, DNS, or Cloudflare routes.
- Copying production credentials into Preview or Production for the demo.
- Running any production migration (Gate B remains closed).

If any of this cannot be confirmed at deploy time, keep `dpl_DmSrtuWFqL47eeXcRVd7ZoZDHe7i` in production.

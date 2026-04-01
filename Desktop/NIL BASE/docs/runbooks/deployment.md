# Deployment Runbook

This runbook covers deploying NIL Base to a Railway environment. Run every step in sequence. Stop and resolve before proceeding if any step fails.

---

## Pre-deployment checklist

### 1. Environment variables — auth

| Variable | Required | Notes |
|---|---|---|
| `CLERK_SECRET_KEY` | Yes | Clerk dashboard → API Keys |
| `CLERK_WEBHOOK_SECRET` | Yes | Clerk dashboard → Webhooks → signing secret |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk dashboard → API Keys |

### 2. Environment variables — database

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string (Railway provisions this) |

### 3. Environment variables — storage

| Variable | Required | Notes |
|---|---|---|
| `S3_BUCKET` | Yes | S3-compatible bucket name |
| `S3_REGION` | Yes | e.g. `us-east-1` |
| `AWS_ACCESS_KEY_ID` | Yes | IAM user with bucket read/write |
| `AWS_SECRET_ACCESS_KEY` | Yes | IAM user secret |
| `S3_ENDPOINT` | No | Custom endpoint for non-AWS providers (e.g. Cloudflare R2, MinIO) |

### 4. Environment variables — runtime

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | Yes | Must be `production` in prod deployments |
| `SKIP_ENV_VALIDATION` | No | Must NOT be set to `1` in production — this disables fail-close env validation |

### 5. Environment variables — worker process

| Variable | Required | Notes |
|---|---|---|
| `OPENAI_API_KEY` | Recommended | AI provider key for document extraction and packet summary jobs. Worker warns at startup if absent but does not abort. |
| `ANTHROPIC_API_KEY` | Recommended | Alternative AI provider key. At least one of `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` should be set. |

---

## Migration gate

Before deploying any version that includes schema changes:

1. Confirm Prisma migration files are present and committed:
   ```
   ls prisma/migrations/
   ```
2. Apply migrations (Railway deploy script or manual):
   ```
   npx prisma migrate deploy
   ```
3. Confirm migration table is up-to-date:
   ```
   npx prisma migrate status
   ```
4. If migration fails: **do not deploy the new app binary**. Roll back the migration and fix the schema.

---

## Build gate

Run these locally before pushing to the deploy branch. All must exit 0.

```bash
npm run db:generate     # Must exit 0
npm run typecheck      # Must exit 0
npm run lint           # Must exit 0 (zero warnings — --max-warnings 0 is enforced)
npm run test           # Must exit 0
npm run build:clean    # Must exit 0
```

`npm run build` now runs through `scripts/run-next-build.mjs`, which writes build output to a
timestamped `.next-build-*` directory and records the active build directory in `.next-build-dir`.
`npm run start` reads `.next-build-dir` to start the matching build output. This avoids stale
Windows lock collisions on a fixed `.next` directory.

If any of these fail: block the deploy, fix, re-run all four.

---

## Railway service configuration

Set these values in the Railway dashboard for each service before the first deploy. These are not auto-detected.

### Web service

| Setting | Value |
|---|---|
| Build command | `npm ci && npm run db:generate && npm run build` |
| Start command | `npm run start` |
| Health check path | `/api/health` |

### Worker service

| Setting | Value |
|---|---|
| Build command | `npm ci && npm run db:generate` |
| Start command | `npm run worker` |

### Release command (web service only)

Set the Railway release command on the web service to:

```bash
npm run db:migrate:deploy
```

This runs `prisma migrate deploy` before each new binary starts. It is safe to run multiple times (idempotent for already-applied migrations). If it fails, do not proceed with the deploy.

---

## Deployment steps (Railway)

1. Push to the deploy branch (Railway auto-deploys on push):
   ```
   git push origin main
   ```
2. Monitor Railway deploy logs for the web service:
   - `Generating Prisma client...` or `✓ Generated Prisma client`
   - `Compiled successfully` (Next.js build)
   - No TypeScript errors
3. Monitor Railway deploy logs for the release command:
   - `The following migration(s) have been applied:` (or "No pending migrations")
   - No migration failure lines
4. After the web service starts, confirm in web service logs:
   - `[startup] Deployment readiness check passed.`
5. After the worker service starts, confirm in worker service logs:
   - `[worker] pg-boss started`
   - `[worker] handlers registered — waiting for jobs`
6. Run the full smoke-test script (see `docs/release/staging-smoke-test-script.md`).

**Note:** There is no automated CI pipeline. All pre-deploy gates (typecheck, lint, test, build) must be run manually before pushing.

---

## Rollback procedure

1. Identify the last known-good Railway deployment in the Railway dashboard.
2. Click "Rollback" on that deployment.
3. If schema changes were included, you may need to run a compensating migration. Assess carefully — never run `migrate reset` on production.

---

## Post-deployment validation

The worker startup already calls `assertWorkerReady()` from `src/lib/env-check.ts` and exits
with code 1 on failure. The web process runs `validateDeploymentReadiness()` in
`src/instrumentation.ts` at startup and exits with code 1 in production if any required
variable is missing.

## Startup env validation

The web process calls `register()` in `src/instrumentation.ts` at startup, which runs
`validateDeploymentReadiness()` from `src/lib/env-check.ts`. In production, missing critical
variables abort the process with exit code 1. Warnings (e.g. missing optional vars) are
logged but do not abort.

The worker process calls `assertWorkerReady()` from `src/lib/env-check.ts` at the top of
`worker/index.ts` and exits with code 1 if any critical variable is missing.

To manually run the deployment readiness check:

```bash
# Uses tsx so the TypeScript source can be executed directly.
npx tsx -e "import { validateDeploymentReadiness } from './src/lib/env-check.js'; const r = validateDeploymentReadiness(); if (!r.passed) { console.error(r.missing); process.exit(1); } else { console.log('passed'); }"
```

---

## Health check

The web process exposes a health endpoint at `/api/health`. After deploy, verify:

```bash
curl https://<your-railway-url>/api/health
# Expected HTTP 200:
# {"status":"ok","db":"up","timestamp":"<ISO-8601>"}
#
# If DB is unreachable, HTTP 503:
# {"status":"degraded","db":"unreachable","timestamp":"<ISO-8601>"}
```

The endpoint performs a live `SELECT 1` against the database. HTTP 200 means the process and
database are both reachable. HTTP 503 means the process is up but the database is unreachable —
investigate Railway Postgres before directing traffic to the deployment.

If the endpoint returns non-200, the deploy is unhealthy. Roll back immediately:
1. Open the Railway dashboard.
2. Identify the last known-good deployment.
3. Click **Rollback** on that deployment.
4. Re-verify `/api/health` after rollback completes.

---

## Pilot-build limitations

### Packet export is JSON only (no PDF)

In the current pilot build, the "Export Packet" action produces a structured `.json` file
containing packet metadata, deal summary, evidence fields, and AI-generated narrative. A
rendered PDF is **not** produced.

- Filenames follow the pattern `packet-data-export-v<version>-<packetId>.json`.
- MIME type is `application/json`.
- The UI download link delivers the JSON file directly.

**What to tell design partners:**
> The export you receive is a JSON data file. It contains all deal and packet data in
> machine-readable form. A human-readable PDF export is on the roadmap and will be
> available in a future release.

Do not describe this export as a PDF in any pilot communication. The schema enum value
`PACKET_PDF` is an internal artifact type label carried over from the schema; it does
not reflect the actual output format in this build.

---

### Analytics sanity checks

After deploying a version that includes the analytics migration:

1. Create a test deal and advance it to DRAFT → REVIEW → READY.
2. Confirm `deal_metric_events` contains rows for `INTAKE_STARTED`, `REVIEWER_FIRST_TOUCHED`, and `DEAL_REACHED_READY`.
3. Confirm `getOrgMetricsSnapshot` returns non-null `sampleCount` for latency.

### Admin config isolation check

After any version that modifies `org_configs`:

1. Create an org config with custom review rules.
2. Confirm the org config does not affect a second org (org isolation test).
3. Confirm `audit_events` has an `org.config.review_rules.updated` row with the correct `organizationId`.

---

---

## Dependency reproducibility

### Lockfile strategy

NIL Base uses `npm` and commits `package-lock.json` to the repository. The lockfile is the
sole mechanism for reproducible builds across developer machines and Railway deploys.

**Rules:**
- `package-lock.json` must always be committed alongside any `package.json` change.
- Railway runs `npm ci` in the build step, which installs exactly the lockfile-pinned versions.
- Do not run `npm install --legacy-peer-deps` or any command that modifies the lockfile in
  the Railway build step; run it locally, review the diff, then commit.
- If the lockfile is ever out of sync with `package.json`, the next `npm ci` will fail.
  Run `npm install` locally to regenerate, review the diff, and commit.

**Note:** There is no automated CI pipeline in this repository. Pre-deploy gates (typecheck, lint, test, build) are the developer's responsibility to run locally before pushing.

---

## On-call contacts

Update this section with team contacts before going to production.

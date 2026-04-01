# Go-Live Sequence

**Purpose:** Exact operator sequence for deploying NIL Base to a Railway staging or production environment. Follow every step in order. If any step fails, stop and resolve before proceeding. Do not skip steps.

---

## Prerequisites (Verify Before Starting)

- Railway project exists with three services: **web**, **worker**, and **Postgres**.
- You have Railway CLI access or dashboard access to set env vars and read logs.
- You have access to the Clerk dashboard for the target environment.
- You have access to an S3-compatible bucket with read/write IAM credentials.
- The `package-lock.json` is committed and current (`npm ci` will succeed from it).

---

## Step 1: Set Environment Variables

Set the following variables in **both** Railway services (web and worker) unless noted otherwise.

### Auth (both services)

| Variable | Required | Where to find |
|---|---|---|
| `CLERK_SECRET_KEY` | Yes | Clerk dashboard → API Keys |
| `CLERK_WEBHOOK_SECRET` | Yes | Clerk dashboard → Webhooks → signing secret |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk dashboard → API Keys |

### Database (both services)

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | Yes | Railway auto-generates this for the Postgres service; use the internal connection string |

### Storage (both services)

| Variable | Required | Notes |
|---|---|---|
| `S3_BUCKET` | Yes | Bucket name |
| `S3_REGION` | Yes | e.g. `us-east-1` |
| `AWS_ACCESS_KEY_ID` | Yes | IAM user with read/write on the bucket |
| `AWS_SECRET_ACCESS_KEY` | Yes | IAM user secret |
| `S3_ENDPOINT` | No | Required only for non-AWS providers (Cloudflare R2, MinIO) |

### Runtime (both services)

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | Yes | Must be `production` |
| `SKIP_ENV_VALIDATION` | Must NOT be set | If set to `1` in production, the web/worker startup check will fail-close |

### AI (worker service only — never set on web service)

| Variable | Required | Notes |
|---|---|---|
| `OPENAI_API_KEY` | Recommended | AI document extraction and packet summary jobs. Worker warns at startup if absent but does not abort. AI jobs will fail at runtime without at least one key. |
| `ANTHROPIC_API_KEY` | Recommended | Alternative AI provider. Set at least one of the two. |

**Rollback decision point 1:** If any required variable is missing or wrong, do not proceed to step 2. Fix the variable and re-verify.

---

## Step 2: Set Railway Service Configuration

### Web service

| Setting | Value |
|---|---|
| Build command | `npm ci && npm run build` |
| Start command | `npm run start` |
| Health check path | `/api/health` |
| Health check timeout | 30 seconds |

The `npm run build` script now runs `prisma generate && next build` (as of this release). Do not override this with a bare `next build`.

### Worker service

| Setting | Value |
|---|---|
| Build command | `npm ci` |
| Start command | `npm run worker` |
| Health check | None (worker has no HTTP endpoint; liveness is confirmed via logs) |

### Release command (run once before new web/worker binary starts)

Set the Railway release command on the **web service** to:

```bash
npm run db:migrate:deploy
```

This applies pending Prisma migrations before the new code is served. It runs `prisma migrate deploy` which is safe to run multiple times (idempotent for already-applied migrations).

**Rollback decision point 2:** If `db:migrate:deploy` fails, do not deploy the new binary. Roll back any schema change, fix the migration, and re-deploy.

---

## Step 3: Apply Migrations

Before deploying any new version that includes schema changes, verify the migration state manually:

```bash
# From a machine with access to the staging DATABASE_URL:
DATABASE_URL="<staging-url>" npx prisma migrate status
```

Expected: All migration files shown as applied. No `unapplied` entries.

If there are unapplied migrations:
```bash
DATABASE_URL="<staging-url>" npx prisma migrate deploy
```

Never run `prisma migrate reset` on any database that contains data.

**Rollback decision point 3:** If migration fails with a destructive error (duplicate column, constraint violation, etc.), do not start the new binary. Assess whether a compensating migration is needed. Note the previous working Railway deployment ID before deploying anything.

---

## Step 4: Build and Generate

The build now runs automatically on Railway push. The steps are:

```
npm ci                   ← Railway installs exact lockfile dependencies
npm run build            ← runs: prisma generate && next build
```

`prisma generate` writes the Prisma client to `src/generated/prisma/` at build time. This is required because `src/generated/prisma/` is gitignored and does not exist in the repo.

Verify in Railway build logs:
- `Generating Prisma client...` (or `✓ Generated Prisma client`)
- `Compiled successfully` (Next.js build)
- No TypeScript errors

**Rollback decision point 4:** If the build step fails on TypeScript errors or missing module errors, the code has a compile-time issue. Do not promote the build to the running service.

---

## Step 5: Env Validation Verification

After the web service starts:

### 5.1 Check web service logs

Look for:
```
[startup] Deployment readiness check passed.
```

If instead you see:
```
[startup] Deployment readiness check FAILED. Missing: [...]
```

The web process will exit with code 1 in production (Railway shows a crash). Fix the listed missing variable and redeploy.

### 5.2 Manual env check (optional, if startup fails)

From a machine with the env set up:
```bash
npx tsx -e "
  import('./src/lib/env-check.js').then(({ validateDeploymentReadiness }) => {
    const r = validateDeploymentReadiness();
    if (!r.passed) { console.error('FAILED:', r.missing); process.exit(1); }
    else { console.log('passed'); console.warn('warnings:', r.warnings); }
  });
"
```

Expected: `passed` with no fatal missing entries.

---

## Step 6: Worker Startup Checks

After the worker service starts, check Railway worker service logs for:

```
[worker] starting pg-boss...
[worker] pg-boss started
[worker] handlers registered — waiting for jobs
```

The two registered handlers are:
- `document.extract`
- `packet.ai-summary`

If AI keys are absent, this warning appears but is non-fatal:
```
[env-check] Worker warnings: [ai] No AI provider key found (OPENAI_API_KEY or ANTHROPIC_API_KEY) — AI extraction jobs will fail
```

**Rollback decision point 5:** If the worker exits with code 1 or shows `[env-check] Worker environment check failed`, the worker is not processing jobs. AI extraction and packet AI summary are inactive until fixed.

---

## Step 7: Health Check

```bash
curl https://<your-railway-url>/api/health
```

Expected:
```json
{"status":"ok","db":"up","timestamp":"<ISO-8601>"}
```

HTTP 200 means the web process and database are both reachable.  
HTTP 503 means the process is up but the database is unreachable — investigate Railway Postgres before directing traffic.

**Rollback decision point 6:** Any non-200 response from `/api/health` means the deployment is unhealthy. Roll back immediately:
1. Open the Railway dashboard.
2. Identify the last known-good deployment.
3. Click **Rollback** on that deployment.
4. Re-verify `/api/health` on the rolled-back deployment.
5. Investigate root cause before reattempting.

---

## Step 8: Smoke Test

Execute `docs/release/staging-smoke-test-script.md` in full. Do not skip sections.

**Rollback decision point 7:** If any smoke test section produces a FAIL result, the deployment is NOT STABLE. Do not onboard pilot users. Fix the issue, redeploy, and re-run the smoke test from step 1.

---

## Step 9: Rollback Decision Points Summary

| Point | Condition | Action |
|---|---|---|
| RP-1 | Missing required env var | Fix var, do not proceed |
| RP-2 | `migrate deploy` fails | Do not start new binary; fix migration |
| RP-3 | Migration schema error | Assess compensating migration; do not run `migrate reset` |
| RP-4 | Build fails (TypeScript/compile error) | Fix code; do not promote build |
| RP-5 | Worker exits with code 1 | Fix missing env vars; redeploy worker |
| RP-6 | `/api/health` returns non-200 | Roll back in Railway dashboard immediately |
| RP-7 | Smoke test FAIL | Do not onboard users; fix and re-run full smoke test |

---

## Step 10: Pilot Onboarding

Only proceed here after Step 8 produces `Overall: STABLE` with a human signature.

1. Update on-call contacts in `docs/runbooks/deployment.md`.
2. Share `docs/release/pilot-limitations.md` with each design partner before they start.
3. Provide design partners with the staging URL and their Clerk invitation (sent via the operator dashboard).
4. Retain the signed smoke-test result block from Step 8 as the deploy evidence record.

---

## Rollback Procedure (Any Time After Go-Live)

1. Open the Railway dashboard.
2. Identify the last stable deployment (use the deployment ID from your smoke-test sign-off).
3. Click **Rollback** on that deployment.
4. If the rollback version ran different migrations: assess whether the new data created since the rollback point is compatible with the older schema. If yes, proceed. If schema columns that now exist are missing in the old version, you need a compensating migration rather than a simple rollback.
5. Re-run `/api/health` after rollback completes to confirm the service is healthy.
6. Never run `prisma migrate reset` on production.

---

*This sequence must be executed top-to-bottom without skipping steps. If any step fails, stop at that step. The next action is always to fix the failing step, not to continue to the next one.*

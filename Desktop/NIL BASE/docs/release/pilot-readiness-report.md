# Pilot Readiness Report

**Release:** Closed Design-Partner Pilot — NIL Base  
**Date:** 2026-03-24  
**Environment assessed:** Local repo only — no staging infrastructure was accessible from this environment  
**Assessed by:** Agent operational pass  

---

## Release Status: YELLOW

**Rationale:** Core workflow code is present, modularly structured, and service-layer tested. Deploy plumbing (env validation, health endpoint, migration files, worker startup) is documented and code-verifiable. However, no staging run has been executed, which means every Railway-specific operational claim is UNVERIFIED. One confirmed build blocker has been removed in this pass (`prisma generate` was not wired into the build script). Status cannot be promoted to GREEN until a human executes the go-live sequence against a real Railway deployment and produces a signed smoke-test report.

---

## Verified Launch-Critical Paths

These paths are confirmed from code, tests, and docs. They are NOT verified on live staging infrastructure.

| Path | Verification Method |
|---|---|
| Build-time env validation aborts if required vars are absent | `next.config.ts` imports `src/lib/env.ts` (t3-env + zod); missing var throws at build time |
| Runtime env validation aborts web process in production | `src/instrumentation.ts` calls `validateDeploymentReadiness()`, exits with code 1 if failed; 11 unit tests in `tests/unit/lib/env-check.test.ts` |
| Worker startup aborts if critical vars are missing | `worker/index.ts` calls `assertWorkerReady()` before pg-boss starts; exits code 1 on failure; unit-tested |
| Health endpoint exists and queries the DB | `src/app/api/health/route.ts` does `SELECT 1` via Prisma; returns 200 `{status:"ok",db:"up"}` or 503 `{status:"degraded",db:"unreachable"}` |
| 5 Prisma migrations are present and ordered | Files exist: `20260318_add_org_onboarding_foundation`, `20260321_expand_packet_builder_mvp`, `20260322000001_add_exports_and_portal_tasks`, `20260322120000_add_ai_support`, `20260323_add_analytics_and_org_config` |
| Prisma client generation is wired into `npm run build` | Fixed in this pass: `build` is now `prisma generate && next build` |
| Org-level data isolation on all queries | `withOrgScope(orgId)` is called in every query function; verified by 9 integration test files |
| Deal intake flow (create→party→deliverable→status transition) | `tests/integration/deals/intake-flow.test.ts` — 4 describe blocks, mocked DB/auth |
| Review workflow (assign→issue create→resolve→ready gate) | `tests/integration/review/review-flow.test.ts` — covers blocking and unblocking |
| Packet generation (happy path, blocking, versioning) | `tests/integration/packet-builder/packet-generation-flow.test.ts` |
| Export org isolation and UUID input hardening | `tests/integration/exports/export-org-isolation.test.ts` — path traversal and SQL injection inputs rejected |
| Export artifact is JSON data file, not PDF | `src/modules/exports/service.ts` `generatePacketExport`: MIME type `application/json`, filename `packet-data-export-v<version>-<id>.json`; enum value `PACKET_PDF` is a schema label artifact |
| Audit CSV export is synchronous and org-scoped | `generateAuditCsvExport` in `src/modules/exports/service.ts`; builds CSV in memory, uploads to S3 |
| Portal scoping (athlete sees only their own data) | `tests/integration/portal/portal-scoping.test.ts` |
| AI extraction falls through on failure | Worker handler validates payload then catches LLM errors; worker still processes non-AI jobs without AI keys |
| Audit events are best-effort (failures logged, not thrown) | Documented in `docs/checklists/security-review.md` as a known compliance decision |
| Signed URLs for document download (no raw S3 paths to client) | `getExportDownloadUrl` calls storage `generateDownloadUrl` which returns presigned URL |

---

## Unverified Launch-Critical Paths

Everything below requires a human to execute against a running Railway deployment and produce evidence.

| Path | What to Verify |
|---|---|
| Railway project is configured with separate web and worker services | Check Railway dashboard — two services exist, each with correct start command |
| Railway web service build command runs `prisma generate && next build` | Confirmed in code after this pass; must verify Railway picks up new `package.json` build script |
| Railway worker service start command is `npm run worker` | Must be set in Railway worker service settings; not auto-detected |
| `prisma migrate deploy` runs before new code is served | Must be a Railway release command or one-off pre-deploy step; verify in Railway deploy logs |
| `prisma migrate status` shows no pending migrations | Run on staging DB after deploy |
| All required env vars are set in Railway (both services) | See go-live-sequence.md env checklist |
| Web process prints `[startup] Deployment readiness check passed.` | Check Railway web service logs after deploy |
| Worker process prints `[worker] pg-boss started` and `[worker] handlers registered — waiting for jobs` | Check Railway worker service logs |
| `/api/health` returns HTTP 200 with `{status:"ok",db:"up"}` | `curl https://<staging-url>/api/health` |
| File upload via presigned PUT URL works against staging S3/R2 bucket | Upload a test document in UI; check it appears in athlete record |
| AI document extraction job enqueues and completes | Upload a document; check worker logs for `document.extract` job processing |
| Packet AI summary job enqueues | Generate a packet; check worker logs for `packet.ai-summary` job |
| Clerk webhook receives and processes events without silent errors | Check Railway web logs for `clerk.webhook: handler threw unexpectedly` after Clerk invitations |
| Reviewer-assignment notification appears in notification feed | Full flow: assign reviewer → check `/dashboard/notifications` |
| Cross-org isolation holds in staging (not just in tests) | Sign in as Org B user; attempt direct URL with Org A entity IDs |

---

## Blockers by Severity

### Blocker (deploy-fatal)

| ID | Issue | Status |
|---|---|---|
| B-01 | `build` script was `next build` only; `src/generated/prisma` is gitignored and would not exist at Railway build time, causing TypeScript compilation failure | **FIXED in this pass** — `build` is now `prisma generate && next build` |

### High (requires operator action before directing pilot traffic)

| ID | Issue | Action required |
|---|---|---|
| H-01 | No staging deployment has been executed; all Railway-specific claims are UNVERIFIED | Human must execute go-live-sequence.md and sign off smoke-test |
| H-02 | Worker README (`worker/README.md`) lists 4 job types but only 2 are registered in `worker/index.ts` (`document.extract`, `packet.ai-summary`). `packet.generate-pdf`, `export.generate-csv`, `notification.send-email` are not wired. Email notifications are not delivered. | Update worker README (done in this pass); communicate to design partners that email notifications are not active |
| H-03 | No real E2E (Playwright) tests exist for any workflow path beyond root-page HTTP 200 | Staging smoke-test checklist is the only coverage; operator must execute it manually |

### Medium (known limitations; acceptable for closed pilot)

| ID | Issue | Note |
|---|---|---|
| M-01 | No CI pipeline; all build/lint/test gates are manual | Operator must run `npm run typecheck && npm run lint && npm run test && npm run build` locally before pushing |
| M-02 | AI key absence causes worker warnings but not crash; AI jobs fail at runtime if no key is set | Set `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` in Railway worker service env before enabling AI features |
| M-03 | Audit events are best-effort; DB write failures are swallowed | Acceptable for design-partner pilot; add alerting before regulated deployment |
| M-04 | Clerk webhook handler errors return HTTP 200 (Clerk will not retry) | Monitor Railway logs for `clerk.webhook: handler threw unexpectedly` after every deploy |
| M-05 | On-call contacts in deployment.md are placeholder | Fill in before directing real partner traffic |
| M-06 | README.md says "Phase 1 / step 1.1 — Bootstrap only" — severely stale | Does not affect operation; update before sharing repo with partners |

---

## Security / Compliance Gaps

These are known decisions, not new findings. They are acceptable for a closed design-partner pilot.

| Gap | Status |
|---|---|
| Audit events are best-effort (DB failures swallowed) | Acceptable for pilot; needs strong guarantees before regulated/enterprise deployment |
| Clerk webhook errors return HTTP 200 (no retry) | Known gap; mitigated by log monitoring |
| No MFA enforcement in code; MFA is Clerk-side configuration | Verify Clerk org settings require MFA before opening pilot |
| `createAuditEvent` is never rolled back with its parent transaction | Known; acceptable for current scale |

---

## Observability Gaps

| Gap | Impact |
|---|---|
| No alerting on Railway; only log inspection | Worker failures, job queue backup, and DB issues require proactive log monitoring |
| Worker has no HTTP health endpoint | Worker liveness depends on Railway process management and log inspection; no programmatic probe |
| No distributed tracing | Acceptable for pilot; structured logs in place |
| Prompt log table (`AiRun`) exists in schema but no alert if AI extraction backlog grows | Monitor worker logs manually |

---

## Rollback Gaps

| Gap | Impact |
|---|---|
| Rollback procedure requires Railway dashboard click + manual schema assessment | Documented in deployment.md; no automated rollback |
| No compensating migration is pre-written for each migration | If a migration must be rolled back, operator must write and apply a compensating migration manually; never use `migrate reset` on production |
| No pinned rollback-to commit is documented | Before each deploy, operator should note the current Railway deployment ID from the dashboard |

---

## Exact Next Actions Before Pilot

These must be completed in order by a human operator with Railway access.

1. **Confirm Railway project** has two services: one for web (`next start`), one for worker (`npm run worker`). Add a third Postgres service if not already present.
2. **Set all required env vars** in both Railway services per the env-var tables in `docs/runbooks/deployment.md`. Confirm `SKIP_ENV_VALIDATION` is NOT set in either service.
3. **Set Railway web service build command** to `npm run build` (which now includes `prisma generate`).
4. **Set Railway release command** (or a pre-deploy one-off) to `npm run db:migrate:deploy`.
5. **Deploy to staging** by pushing to the target branch. Monitor Railway build logs for:
   - `Generating Prisma client...`
   - `Next.js build completed`
6. **Verify worker startup** in Railway worker service logs:
   - `[worker] pg-boss started`
   - `[worker] handlers registered — waiting for jobs`
   - No `[env-check]` failure lines
7. **Verify web startup** in Railway web service logs:
   - `[startup] Deployment readiness check passed.`
8. **Verify health endpoint:** `curl https://<staging-url>/api/health` → HTTP 200 `{"status":"ok","db":"up"}`
9. **Execute full staging-smoke-test-script.md** with a test org and test Clerk account.
10. **Sign off the smoke-test** result block with git SHA, date, and operator name. File must show `Overall: STABLE` before pilot users are onboarded.
11. **Update on-call contacts** in `docs/runbooks/deployment.md`.
12. **Brief design partners** on pilot limitations (see `docs/release/pilot-limitations.md`).

---

*This report is based on static analysis of the local repository only. No live infrastructure was accessed. All UNVERIFIED claims require human execution of the go-live sequence.*

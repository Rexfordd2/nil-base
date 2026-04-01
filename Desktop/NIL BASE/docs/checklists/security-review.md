# Security Review Checklist

Use this checklist when reviewing AI-generated code changes or any PR that touches auth, data access, or external integrations.

---

## Authorization

- [ ] Every server action and route handler calls `requireOrgAccess(orgId, permission)` before any data operation.
- [ ] No ad hoc role checks in page components — all permission logic goes through `canPerform` or `requireOrgAccess`.
- [ ] No cross-org data leakage: every Prisma query includes `organizationId` in the `where` clause.
- [ ] `withOrgScope(orgId)` is used consistently for all scoped queries.
- [ ] Athlete portal routes call `requireAthletePortalContext` — not generic org membership checks.
- [ ] Background worker jobs validate org membership before processing payloads.

## Input validation

- [ ] All user inputs pass through a Zod schema before reaching service functions.
- [ ] File uploads validate MIME type, size, and filename before storage.
- [ ] IDs coming from URL params or form data are validated as UUID format where applicable.
- [ ] No `eval`, `Function()`, template injection, or dynamic SQL construction from user input.

## Secrets and credentials

- [ ] No secrets or API keys appear in client-side code or NEXT_PUBLIC_ variables.
- [ ] Signed URLs are used for all document access — never expose raw S3 paths to clients.
- [ ] Worker-only secrets (AI keys) are kept out of `src/lib/env.ts` (web process env).
- [ ] `.env.local` and `.env.production` are in `.gitignore` and not committed.

## Audit trail

- [ ] Every status change, file upload, approval, and revision emits an `AuditEvent`.
- [ ] Notification emissions and reads are audited.
- [ ] No audit events are deleted or mutated after creation.
- **Known compliance decision:** `createAuditEvent` is best-effort — DB write failures are logged and swallowed so they never roll back or block the primary operation. For a design-partner pilot this is acceptable. Before a regulated/enterprise deployment, decide whether strong audit guarantees are required and add alerting if so.

## Data boundaries

- [ ] No direct Prisma calls from page components (`app/**/*.tsx`).
- [ ] Service functions are the only callers of query functions.
- [ ] No raw SQL queries without explicit parameterization.
- [ ] `attachDocumentToDeal` verifies the target deal belongs to the caller's org before linking (`findDealByIdScoped`).
- [ ] `submitMissingItemEvidence` verifies `task.dealId === input.dealId` before writing evidence documents.

## AI-generated code specifics

- [ ] AI-generated service code has been read line-by-line by a human reviewer.
- [ ] All AI-suggested imports resolve to real, vetted packages.
- [ ] No AI-introduced backdoors, logging of secrets, or exfiltration patterns.
- [ ] AI output citations are shown in the UI when extraction results are displayed — no silent AI decisions.
- [ ] AI extraction failures fall through to manual entry — no workflow blocking on AI errors.

## Third-party integrations

- [ ] Any new vendor has a matching ADR in `docs/adrs/`.
- [ ] Webhook endpoints validate the signing secret before processing the payload.
- [ ] Clerk webhook handler validates `svix` signature on every request.
- **Known gap:** Clerk webhook handler errors return HTTP 200 (Clerk will not retry). Silent drift between Clerk and local membership records is possible if a handler exception occurs. Monitor Railway logs for `clerk.webhook: handler threw unexpectedly` entries after every deploy.

## Analytics and metrics

- [ ] Analytics events are derived from real workflow facts — no fake or speculative aggregates.
- [ ] `getOrgMetricsSnapshot` and related functions require `org:manage` — not available to REVIEWER or VIEWER roles.
- [ ] `deal_metric_events` rows are org-scoped (`organizationId` in every query and insert).
- [ ] Analytics write failures (in `recordMetricEvent`) do not surface to the user or block domain operations.

## Admin configuration (org config)

- [ ] `setOrgReviewRules`, `setOrgIssueTypeCatalog`, `setOrgWorkflowTemplate` all require `org:manage`.
- [ ] Workflow template overrides cannot introduce statuses outside the `DealStatus` enum.
- [ ] Org config changes emit audit events with before/after snapshots.
- [ ] `getOrgConfig` falls back to system defaults when no config row exists — no undefined behavior on new orgs.
- [ ] One org's config row cannot be read or written by another org (org-scoped upsert uses `organizationId` as the unique key).

## Worker process hardening

- [ ] Worker handlers validate job payloads with Zod before any DB access — malformed UUIDs are dropped cleanly.
- [ ] Document download size is capped at `MAX_DOCUMENT_BYTES` to prevent worker OOM.
- [ ] Worker startup calls `assertWorkerReady()` — exits with code 1 if critical env vars are missing.
- [ ] AI key absence is a warning, not a fatal error, so the worker still processes non-AI jobs.
- [ ] `handleDocumentExtract` verifies `doc.dealId === payload.dealId` before building AI context — stale or forged jobs are dropped with an audit event.

## Export download hardening

- [ ] `getExportDownloadUrl` validates `exportId` as UUID before any DB query — path traversal and injection attacks rejected at the validation layer.
- [ ] Export artifacts are served via signed URLs only — storage keys are never returned to the client.

---

After completing this checklist, sign off in the PR description with: `Security review: passed` or list open items.

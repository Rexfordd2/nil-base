# ADR-002: Auth with Clerk, Object Storage with S3-Compatible Bucket, Async Jobs with pg-boss

**Status:** Accepted
**Date:** March 2026
**Deciders:** NIL Base founding team

---

## Context

Three infrastructure choices needed to be locked in before implementation begins:

1. **Authentication and multi-tenancy** — the product requires org-level isolation, role-based access, user invitations, and MFA for operator roles.
2. **Document storage** — uploaded contracts, evidence files, and generated packet artifacts cannot be stored in PostgreSQL; they require addressable blob storage with access control.
3. **Async job execution** — document processing, AI extraction, export generation, and email dispatch cannot run inside a request/response cycle.

---

## Decision 1: Clerk for Authentication and Organizations

### Chosen: Clerk

Clerk is used for all user identity, session management, org membership, and invitations.

### Alternatives Considered

| Option | Why Rejected |
|---|---|
| NextAuth.js (self-hosted sessions) | No built-in org/multi-tenancy model; requires custom invitation flow; MFA is complex to add |
| Auth0 | Org model is bolt-on; expensive at the org+MFA tier for an early product |
| Supabase Auth | Tied to Supabase storage, which is out of stack; org model less mature |
| Custom JWT implementation | High security surface area; not justified for MVP |

### Rationale

- Clerk provides **organizations, invitations, and role claims** out of the box — the exact primitive NIL Base needs for multi-tenant advisor orgs.
- **MFA enforcement** is configurable per org without custom code.
- Clerk's `auth()` helper in Next.js App Router server components makes authz straightforward.
- Webhook events (`user.created`, `organizationMembership.updated`) keep the local `users` and `org_memberships` tables in sync.

### Security Posture

- Session tokens are short-lived and managed by Clerk.
- Clerk org membership claims are re-validated on every server action (not cached in application state).
- The local `OrgMembership` table mirrors Clerk but is the source of truth for role checks inside the application.
- MFA is enforced at the Clerk layer before any application session is established.

### Operational Notes

- `CLERK_SECRET_KEY` is a Railway environment secret; never included in client bundles.
- Clerk webhook endpoint (`/api/webhooks/clerk`) verifies the `svix-signature` header before processing.
- Local development uses Clerk's development instance with the `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` env var.

### Failure Handling

- If Clerk is unreachable, users cannot log in. The web process returns a 503. No data is lost.
- Webhook retries are handled by Clerk (up to 5 attempts). The webhook handler is idempotent.

---

## Decision 2: S3-Compatible Object Storage for Documents and Artifacts

### Chosen: S3-compatible bucket (AWS S3 or Cloudflare R2)

All document blobs, generated packet PDFs, and export artifacts are stored in a single S3-compatible bucket, with metadata stored separately in PostgreSQL.

### Alternatives Considered

| Option | Why Rejected |
|---|---|
| Store blobs in PostgreSQL (bytea) | Poor performance at scale; backup/restore complexity; no CDN-level delivery |
| Supabase Storage | Out of stack; ties us to Supabase's pricing model |
| Self-hosted MinIO | Valid for local dev; not justified as a production primary store for MVP |
| Cloudinary / similar | Media-oriented; not ideal for legal documents and contracts |

### Rationale

- Blob storage is separated from metadata storage: PostgreSQL holds `Document.storagePath` (the S3 key); the web process never reads the blob directly.
- **Signed URLs** are generated server-side for every upload (pre-signed PUT) and download (pre-signed GET, 15-minute TTL). The S3 bucket is never publicly accessible.
- File sanitization (MIME type check, size limit) happens before the pre-signed PUT URL is issued.
- The same bucket structure works with AWS S3 in production and a local MinIO instance in development.

### Security Posture

- Bucket is private; no public-read ACL.
- All access is through server-generated signed URLs with short TTL.
- Storage path keys use `orgs/<orgId>/<entityType>/<entityId>/<uuid>.<ext>` — org-scoped by key prefix.
- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `S3_BUCKET` are Railway environment secrets.
- Worker process uses a separate IAM role with write-only access to the `export_artifacts/` prefix.

### Operational Notes

- Bucket name and region are configured via environment variables. The application is provider-agnostic for S3-compatible APIs (works with R2 by setting `S3_ENDPOINT`).
- Local development uses MinIO via Docker Compose.

### Failure Handling

- Pre-signed URL generation failure: server returns an error; upload is not attempted.
- S3 write failure (client-side): metadata record is not created; user sees an error and can retry.
- Signed GET URL expiry: the server generates a new signed URL on the next request.

---

## Decision 3: pg-boss for Async Jobs

### Chosen: pg-boss

All asynchronous work (AI extraction, export generation, email dispatch, notifications) is handled by a pg-boss worker process sharing the application's PostgreSQL database.

### Alternatives Considered

| Option | Why Rejected |
|---|---|
| BullMQ + Redis | Requires a Redis instance; adds a third data store with its own operational cost and failure mode |
| AWS SQS / Google Pub/Sub | External broker; adds latency; overkill for MVP job volume |
| Inngest | Managed service; justified as an ADR-gated addition if job volume warrants it; not justified for MVP |
| In-process setTimeout / background fetch | Not durable; jobs lost on process restart |

### Rationale

- **pg-boss uses PostgreSQL** — the application already depends on Postgres, so no new infrastructure is added.
- Jobs are stored in the `pgboss` schema as rows, giving them ACID guarantees: a job is either enqueued or not — no silent drops.
- Worker failures result in job retries (configurable backoff), not silent data loss.
- Job visibility and debugging is simple: query the `pgboss.job` table directly.

### Job Types in MVP

| Job name | Domain | Trigger |
|---|---|---|
| `document.extract` | ai | Document uploaded |
| `packet.generate-pdf` | exports | Packet generated or revision created |
| `export.generate-csv` | exports | Export requested |
| `notification.send-email` | notifications | Status change, task assigned |

### Security Posture

- Worker process runs with its own `DATABASE_URL` that is scoped to a read/write role without DDL privileges.
- The worker does **not** have access to Clerk secrets or user session tokens.
- Worker reads only the job payload and the minimal data needed to execute each job type.
- AI API keys are available only in the worker environment, not in the web process.

### Operational Notes

- Worker is a separate Railway service running `tsx worker/index.ts`.
- Worker and web process share the same `DATABASE_URL` pointing to the Railway-managed Postgres instance.
- `pg-boss` schema migration runs automatically on worker startup.
- Local development: worker runs as a separate `npm run worker` process alongside `next dev`.

### Failure Handling

- Jobs retry up to 3 times with exponential backoff by default.
- After max retries, the job moves to the `failed` state. The associated entity (Document, ExportArtifact, etc.) is updated to a `FAILED` status.
- Failed job payloads are preserved in the `pgboss.job` table for post-mortem inspection.
- AI jobs that fail set `extractionStatus=FAILED` on the Document record; the deal workflow continues via manual entry.

---

## Combined Security Posture Summary

| Concern | Mitigation |
|---|---|
| Secrets in client bundles | Only `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is public; all others are server-only env vars |
| Cross-org data access | org-scoped S3 key prefix + orgId WHERE clause on all DB queries |
| Document access without auth | All document access via short-lived signed URLs; bucket is private |
| Worker privilege escalation | Worker DB role has no DDL; no access to Clerk or session tokens |
| Webhook forgery | Clerk webhook verifies `svix-signature`; rejects unverified payloads |

---

## Review Trigger

Revisit Clerk if: self-hosted identity is required for a specific enterprise customer.
Revisit S3 provider if: cost or egress fees become a concern at scale (consider R2 as a drop-in replacement).
Revisit pg-boss if: job throughput exceeds ~1,000 jobs/minute sustained (consider Inngest or BullMQ+Redis at that point).

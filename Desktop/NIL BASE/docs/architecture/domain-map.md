# Domain Map

This document defines the fourteen domain modules in the NIL Base modular monolith, their boundaries, integration points, authorization expectations, audit triggers, MVP acceptance criteria, and explicit exclusions.

## Domain Boundaries Rule

Domains may call each other's exported service functions. They must not import each other's `queries.ts` or `validators.ts` directly. Shared primitives live in `src/lib/`.

---

## orgs

**Location:** `src/modules/orgs/`

**Owns:**
- Organization records, billing plan, and configuration
- Org-level role assignments (owner, advisor, reviewer, viewer)
- Invitation lifecycle (pending, accepted, revoked)
- Notification preference settings per org

**Inbound integrations:**
- `auth` — syncs Clerk org membership on webhook events
- All other domains — every domain query passes `orgId` as a required tenant scope

**Outbound integrations:**
- `audit` — emits events on member join, invite, role change, and org config update
- `notifications` — triggers invite emails via notification service

**Authorization:** Only org owners may invite, remove, or change roles. Every query must include `orgId` in the WHERE clause.

**Audit triggers:** org created, member invited, member joined, role changed, member removed, org settings updated

**MVP acceptance criteria:**
- User can create an org and become its owner
- Owner can invite teammates by email with a role
- Invited user can accept an invitation and access the org
- Role check helpers reject under-privileged actions
- Org isolation is enforced on all domain queries (integration test)

**Exclusions:** Billing enforcement, SSO/SAML, org-level analytics dashboards

---

## auth

**Location:** `src/modules/auth/`

**Owns:**
- Clerk session validation helpers
- Current-user context extraction (`getCurrentUser`, `requireOrgAccess`)
- Role resolution from Clerk org membership claims
- MFA enforcement checks

**Inbound integrations:**
- Clerk webhooks — user created, org membership updated
- All route handlers and server actions import `requireOrgAccess`

**Outbound integrations:**
- `orgs` — notifies on new Clerk org membership events
- `audit` — records login events and MFA state changes

**Authorization:** This domain is the authorization enforcement point. Every server action must call a helper from this module before touching data.

**Audit triggers:** user session created, MFA enabled/disabled, role resolved

**MVP acceptance criteria:**
- `requireOrgAccess(orgId, userId, requiredRole)` throws on access denial
- Clerk webhook handler syncs membership to local user table
- MFA enforcement is configurable per org (P2, gated behind org setting)
- All protected routes return 401/403 when unauthenticated or unauthorized

**Exclusions:** Custom SSO flows, self-hosted identity, per-resource ACL beyond role checks

---

## athletes

**Location:** `src/modules/athletes/`

**Owns:**
- Athlete profile (name, DOB, sport, position, eligibility status)
- School history (institution, enrollment dates, transfer events)
- Linked advisors and guardians (by user ID or contact record)
- Athlete notes and internal tags
- File attachments on the athlete record

**Inbound integrations:**
- `orgs` — athlete records belong to an org
- `auth` — role check before mutations
- `documents` — file uploads linked to athlete record
- `timeline` — school changes and transfer events written here are also timeline events

**Outbound integrations:**
- `deals` — deal intake references an athlete record
- `audit` — emits events on profile create, update, advisor link, file attach
- `timeline` — school history changes emit timeline events

**Authorization:** Advisors and owners may create and edit athlete records. Reviewers may read. Athletes (portal users) may read their own record and upload requested documents.

**Audit triggers:** athlete created, profile updated, school record added/changed, advisor linked/unlinked, file attached

**MVP acceptance criteria:**
- User can create an athlete record with required fields (FR-02)
- Advisors, guardians, and notes can be attached and updated
- School history is stored with start/end dates and institution names
- File attachments link to the document store
- Empty state and loading state are implemented in the UI
- Org isolation enforced (integration test)

**Exclusions:** Public athlete profiles, social bios, performance stats, recruiting rankings

---

## deals

**Location:** `src/modules/deals/`

**Owns:**
- Deal record (counterparty, NIL category, compensation value and structure, dates, deliverables)
- Source tag (how the deal was received: email, DM, form, upload)
- Deal status (Draft → Review → Needs Info → Ready → Submitted → Revised → Closed)
- Revision history — each change is a versioned snapshot
- Deal-to-athlete association

**Inbound integrations:**
- `athletes` — deal is linked to an athlete record
- `auth` — role check before mutations
- `documents` — uploaded contracts and supporting docs linked to a deal
- `workflow` — status transition logic is owned by workflow, called from deals

**Outbound integrations:**
- `risk` — risk review runs against a deal record
- `packets` — packet builder reads a deal's fields and attached documents
- `audit` — every status transition, field update, and document attachment emits an event
- `timeline` — deal opened, submitted, and closed events are timeline entries

**Authorization:** Advisors and owners may open and edit deals. Reviewers may add notes and advance/regress status. Athlete portal users may view their own deal and upload requested items.

**Audit triggers:** deal created, field updated, status transitioned, document attached, revision created, deal closed

**MVP acceptance criteria:**
- User can open a deal intake form with all structured fields (FR-03)
- Deliverables can be added with type, due date, and completion state
- Source tag is captured on intake
- Status workflow enforces valid transitions only
- Revision creates a new versioned snapshot preserving prior state (FR-09)
- Org isolation enforced (integration test)
- Empty state and error state exist in the UI

**Exclusions:** Marketplace deal matching, automated counterparty verification, payment processing

---

## documents

**Location:** `src/modules/documents/`

**Owns:**
- Document metadata record (filename, MIME type, size, uploaded-by, linked entity type/ID, extraction status)
- File upload flow (pre-signed PUT URL generation, post-upload metadata write)
- Signed URL generation for document access
- Extraction status lifecycle (pending, processing, done, failed)
- File sanitization checks before upload

**Inbound integrations:**
- `auth` — only org members with write access may upload
- `athletes` and `deals` — files are linked to these entities
- `worker` — extraction job reads document metadata to process blobs

**Outbound integrations:**
- `ai` — passes document content/metadata into extraction jobs
- `audit` — emits events on upload, extraction complete, extraction failed, document deleted
- `packets` — packet builder reads linked documents for inclusion

**Authorization:** Uploads and downloads are scoped to org members. Signed URLs are short-lived (15 minutes). Blob storage keys are never exposed directly; access always goes through the server-generated signed URL.

**Audit triggers:** document uploaded, extraction started, extraction completed, extraction failed, document deleted

**MVP acceptance criteria:**
- Server generates a pre-signed PUT URL; client uploads directly to the bucket
- After upload, metadata record is created with linked entity reference
- Signed GET URL is generated on demand for document view/download
- Extraction status is tracked and surfaced in the UI
- Upload failures are caught and surfaced; manual metadata entry remains operable
- Org isolation enforced on all metadata queries

**Exclusions:** OCR pipeline (owned by worker/ai), version-controlled document editing, e-signature flows

---

## risk

**Location:** `src/modules/risk/`

**Owns:**
- Risk issue records (type, severity, status, reviewer, resolution note)
- Completeness check logic (required-field rules per deal category)
- Rule flag evaluation (associated-entity logic, missing business-purpose flag, etc.)
- Issue status lifecycle: Open → Needs Review → Resolved → Dismissed

**Inbound integrations:**
- `deals` — risk review is triggered when a deal enters Review status
- `auth` — reviewer role required to update issue status
- `ai` — AI red-flag suggestions are written as Open issues with a source citation

**Outbound integrations:**
- `workflow` — risk issues block transition to Ready until all Open issues are resolved or dismissed
- `packets` — unresolved issues are surfaced in the packet issue list
- `audit` — issue created, status changed, reviewer noted, resolution added

**Authorization:** Any org member may view issues. Only reviewers, advisors, and owners may create or change issue status.

**Audit triggers:** issue created (manual or AI), severity set, status transitioned, reviewer note added, issue dismissed

**MVP acceptance criteria:**
- System runs completeness checks and creates issues for missing required fields (FR-05)
- Reviewer can add manual risk notes with severity and next-step instructions (FR-06)
- Issue status transitions are enforced
- AI-flagged issues carry a source citation and are visible as distinct from manual issues
- Open issues prevent a deal from advancing to Ready (workflow block)
- Issue list renders in the UI with empty state and loading state

**Exclusions:** Automated NCAA rule engine, external compliance database lookups, predictive risk scoring

---

## workflow

**Location:** `src/modules/workflow/`

**Owns:**
- Deal status state machine (valid transitions, guards, side effects)
- Status constants (Draft, Review, Needs Info, Ready, Submitted, Revised, Closed)
- Transition guards: blocks Ready if Open risk issues exist, blocks Submitted if packet is not generated
- Owner assignment and due-date tracking per deal

**Inbound integrations:**
- `deals` — workflow transition is invoked when a deal status changes
- `risk` — queries open issue count to enforce the Ready guard
- `packets` — queries packet generation status to enforce the Submitted guard
- `auth` — role checks before advancing or reverting status

**Outbound integrations:**
- `audit` — transition event with before/after state
- `notifications` — status change notification to deal owner and assigned reviewer
- `tasks` — status transitions may generate tasks for deal parties

**Authorization:** Advisors and owners may transition to all states except final Closed (requires reviewer or owner). Reviewers may advance or revert status within their scope. Athletes may not change status directly.

**Audit triggers:** status transitioned (before/after state captured)

**MVP acceptance criteria:**
- Status machine enforces valid transitions only
- Transition to Ready blocked when Open risk issues remain
- All status constants are enums (no magic strings)
- Transition emits audit event with before/after state and actor
- Integration test covers each valid and invalid transition

**Exclusions:** Multi-stage approval chains, external signature workflow, SLA enforcement

---

## tasks

**Location:** `src/modules/tasks/`

**Owns:**
- Task records (title, description, due date, assignee, status: pending/complete, linked entity)
- Task creation on deal status events or manual creation
- Athlete-facing task queue (document upload requests, approval requests)

**Inbound integrations:**
- `workflow` — status transitions generate tasks
- `auth` — only org members or the linked athlete may complete tasks assigned to them
- `deals` — tasks reference a deal or athlete

**Outbound integrations:**
- `notifications` — task assigned and task overdue notifications
- `audit` — task created, completed, due date changed

**Authorization:** Tasks assigned to athletes are visible in the athlete portal. Org members see all tasks for their org.

**Audit triggers:** task created, completed, reassigned, due date changed

**MVP acceptance criteria:**
- Advisor can create a task manually and assign it to an athlete or org member
- Athlete portal user sees their pending tasks and can mark them complete or upload a document
- Tasks list has empty state and loading state
- Overdue tasks are visually surfaced

**Exclusions:** External project management integrations, recurring tasks, SLA escalation engine

---

## packets

**Location:** `src/modules/packets/`

**Owns:**
- Packet records (deal ID, version, generated summary, included document list, export artifact path)
- Packet generation logic: assembles deal fields, risk issues, documents, and AI summary into a structured record
- Export artifact creation (PDF generation job)
- Revision package creation when a deal is revised

**Inbound integrations:**
- `deals` — reads all deal fields
- `documents` — reads linked documents list
- `risk` — reads open and resolved issue list
- `ai` — requests AI-generated summary draft
- `auth` — only advisors and owners may generate packets

**Outbound integrations:**
- `exports` — hands off finalized artifact for download
- `worker` — PDF generation is an async job
- `audit` — packet generated, export artifact created, packet revised

**Authorization:** Advisors and owners generate packets. Athlete portal users may view their own packet (read-only).

**Audit triggers:** packet generated, export artifact created, packet revised, packet downloaded

**MVP acceptance criteria:**
- Packet assembles all deal fields, attached documents, and issue list (FR-07)
- AI summary appears with source citation; if AI fails, summary field is blank and editable manually
- PDF export artifact is created as an async job and surfaced when ready
- Revision packet preserves prior version and creates a new one (FR-09)
- Packet view renders in the UI with loading state while the job runs

**Exclusions:** Template marketplace, branded white-label packets (P2+), e-signature embedding

---

## timeline

**Location:** `src/modules/timeline/`

**Owns:**
- Timeline event records (event type, timestamp, actor, linked athlete ID, linked deal ID, note)
- Event types: recruiting contact, school enrollment, transfer initiated, transfer completed, deal opened, deal submitted, deal revised, deal closed, communication logged

**Inbound integrations:**
- `athletes` — school changes emit timeline events
- `deals` — deal lifecycle events emit timeline events
- `workflow` — status transitions emit timeline events
- `auth` — only org members may write timeline events; athlete portal may read their own

**Outbound integrations:**
- `audit` — timeline event created

**Authorization:** Timeline is append-only. Existing events may not be edited (immutability). Org members write; athlete portal reads their own events.

**Audit triggers:** timeline event created

**MVP acceptance criteria:**
- Timeline displays all events for an athlete in chronological order (FR-11)
- Events from deal lifecycle, school history, and manual entries are unified in one view
- Timeline is append-only (no edit/delete in UI)
- Timeline event list has empty state

**Exclusions:** Recruiting calendar sync, external communication import, analytics dashboards

---

## ai

**Location:** `src/modules/ai/`

**Owns:**
- Extraction job handler: reads document text, calls LLM, writes structured fields back to deal record
- Summary draft generation for packet builder
- Red-flag suggestion generation (outputs to risk as Open issues with source citation)
- Prompt construction: always pulls from deal record, athlete record, and document metadata before generating
- Prompt log records (input context, model, output, latency, cost estimate)
- Fallback flag: if extraction fails, sets `extractionStatus=failed` and leaves fields blank for manual entry

**Inbound integrations:**
- `documents` — triggers extraction after upload
- `packets` — requests summary draft
- `risk` — AI-flagged issues are written here
- `worker` — all AI jobs run asynchronously

**Outbound integrations:**
- `deals` — writes extracted fields back (with `aiExtracted: true` marker)
- `risk` — creates Open issues for red flags with source citation
- `audit` — AI job started, completed, failed, fields written

**Authorization:** AI jobs run under worker credentials with least-privilege access. AI-written fields are marked and visible to users. Users may override any AI-extracted field.

**Audit triggers:** extraction job started, extraction completed, extraction failed, fields written to deal, red-flag issue created

**MVP acceptance criteria:**
- Clause extraction runs on uploaded contracts and writes fields back to the deal (FR-12)
- Every AI-written field is marked with an `aiExtracted` flag and a source snippet citation (FR-07 requirement)
- Summary draft is generated for the packet builder (FR-13)
- If extraction fails, the workflow remains operable through manual entry (non-negotiable #8)
- Prompt logs are stored for review and future tuning
- Red-flag issues created by AI are distinguishable from manually created issues in the UI

**Exclusions:** Floating chat interface, fine-tuning pipeline, model hosting, autonomous deal negotiation

---

## audit

**Location:** `src/modules/audit/`

**Owns:**
- `AuditEvent` records (action, entity type, entity ID, actor user ID, org ID, timestamp, before/after state JSON)
- `createAuditEvent(params)` service function used by all other domains
- Audit trail query API for the UI audit log view
- Immutability enforcement (no update or delete on audit events)

**Inbound integrations:**
- All domains call `audit.createAuditEvent(...)` — this is the one allowed cross-domain write

**Outbound integrations:** None. Audit is a sink, not a source.

**Authorization:** Org members with reviewer or owner role may view the audit trail. Audit events are never editable.

**Audit triggers:** (this domain is the audit trigger recipient — it has no self-audit)

**MVP acceptance criteria:**
- Every status change, file upload, approval, and revision emits an audit event (non-negotiable #6)
- Audit trail UI shows a filterable, paginated log of events for an org
- Events cannot be edited or deleted through any application path
- Audit trail export is available as a CSV via the exports domain

**Exclusions:** External SIEM integration, real-time streaming audit feed, per-field diff viewer (deferred to P2)

---

## exports

**Location:** `src/modules/exports/`

**Owns:**
- Export job records and artifact generation
- PDF packet export (assembles packet content into a PDF via a worker job)
- CSV export of deal records, audit trail, and athlete records
- Download URL generation (signed S3 URL to completed artifact)

**Inbound integrations:**
- `packets` — hands off packet content for PDF generation
- `audit` — exports audit trail on request
- `auth` — only org members with appropriate role may request exports
- `worker` — export jobs are async

**Outbound integrations:**
- `audit` — export requested, export completed

**Authorization:** Advisors and owners may generate exports. Athlete portal users may download their own packet PDF.

**Audit triggers:** export requested, export artifact ready, export downloaded

**MVP acceptance criteria:**
- User can export a deal record and packet to PDF (FR-14)
- User can export audit trail to CSV (FR-14)
- Athlete record can be exported to PDF
- Export artifacts are stored in S3 and accessed via signed URL
- Export status is shown in the UI (queued → processing → ready → download link)

**Exclusions:** Scheduled recurring exports, third-party report delivery, advanced data warehouse integration

---

## notifications

**Location:** `src/modules/notifications/`

**Owns:**
- Notification records (user ID, type, message, read state, linked entity)
- In-app notification feed
- Email notification dispatch (via transactional email provider, one ADR-justified vendor)
- Notification preference checks before dispatch

**Inbound integrations:**
- `workflow` — status change notifications
- `tasks` — task assigned and task overdue notifications
- `orgs` — invitation email
- `worker` — email dispatch runs as a background job

**Outbound integrations:**
- `audit` — notification sent event

**Authorization:** Users only see their own notifications. Unsubscribe preferences are respected.

**Audit triggers:** notification sent

**MVP acceptance criteria:**
- In-app notification appears when a deal status changes or a task is assigned
- Email notification is sent for deal status change and new task (P1)
- Notification preference settings are respected
- Notifications are marked read and have empty state in the UI

**Exclusions:** SMS/push notifications, notification marketplace, Slack/Teams integrations

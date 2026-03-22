# MVP Task Graph

This document is the executable build plan for NIL Base. It translates the PRD into a phased delivery sequence with dependencies, acceptance gates, repo touch points, and a strict MVP vs. out-of-scope split.

**Build order is proposed below. Execution of Phase 1 begins after this plan is approved.**

---

## Out of Scope — Never Build in MVP

The following are explicitly excluded. Any feature request touching these areas requires a new ADR and explicit approval before implementation:

| Excluded Feature | Reason |
|---|---|
| Marketplace or brand discovery network | Broadens beyond advisor workflow wedge |
| Social feed or creator platform | Consumer product, not operator workflow |
| Standalone generic AI chatbot | AI belongs inside workflow steps only |
| Native payments or escrow | Requires separate compliance and legal review |
| Native iOS / Android apps | Not justified until web usage is established |
| Advanced analytics platform | Requires proprietary dataset not yet built |
| All-sports / all-geography launch | Football, transfer, and associated-entity first |
| E-signature flows (MVP) | Out of scope for V1; document upload is sufficient |

---

## PRD Requirement to Phase Mapping

| FR ID | Requirement | Phase | Priority |
|---|---|---|---|
| FR-01 | Org creation, invitations, role-based access | Phase 1 | P0 |
| FR-02 | Athlete record with advisors, parents, schools, notes | Phase 1 | P0 |
| FR-03 | Deal intake form with all structured fields | Phase 1 | P0 |
| FR-04 | Document uploads linked to deal and athlete record | Phase 1 | P0 |
| FR-05 | Completeness checks and missing-field flags | Phase 2 | P0 |
| FR-06 | Reviewer risk notes, severity, next-step instructions | Phase 2 | P0 |
| FR-07 | Packet summary with fields, files, and issue list | Phase 2 | P0 |
| FR-08 | Deal workflow status transitions | Phase 1 | P0 |
| FR-09 | Revision history — who changed what and when | Phase 2 | P0 |
| FR-10 | Athlete portal — tasks, uploads, approvals | Phase 3 | P1 |
| FR-11 | Timeline events — recruiting, transfer, deal activities | Phase 3 | P1 |
| FR-12 | AI clause extraction from uploaded contracts | Phase 4 | P1 |
| FR-13 | AI packet summary draft and suggested questions | Phase 4 | P1 |
| FR-14 | Export to PDF/CSV with audit trail | Phase 2 | P1 |
| FR-15 | Admin config for rule flags and workflow templates | Post-MVP | P2 |

---

## Phase 1: Foundation and Core Records

**Goal:** Design partner can create an org, add an athlete, open a deal, upload documents, and move the deal through status stages without any spreadsheet dependency.

**PRD sprint window:** Days 1–30
**Done means:** A paying design partner can run a real deal from intake through manual review using only this product.

### 1.1 — Project Bootstrap

**Acceptance gate:** Next.js app runs locally and on Railway with Clerk auth working.

Repo touch points:
- `package.json` — Next.js, Tailwind, shadcn/ui, Prisma, Clerk, pg-boss, Vitest, Playwright
- `next.config.ts`
- `tailwind.config.ts`
- `src/app/layout.tsx` — ClerkProvider wrapper
- `src/lib/db.ts` — Prisma client singleton
- `src/lib/authz.ts` — `requireOrgAccess` helper
- `src/lib/errors.ts` — typed error classes
- `.env.example`
- `docker-compose.yml` — Postgres + MinIO for local dev
- `prisma/schema.prisma` — initial empty schema

Dependencies: None

---

### 1.2 — orgs + auth domain

**Acceptance gate:** User can sign up with Clerk, create an org, invite a teammate by email, and the teammate can accept and access the org with the correct role.

Repo touch points:
- `prisma/schema.prisma` — Organization, User, OrgMembership, Invitation models
- `prisma/migrations/<ts>_init_orgs/`
- `src/modules/orgs/queries.ts`
- `src/modules/orgs/service.ts`
- `src/modules/orgs/validators.ts`
- `src/modules/orgs/types.ts`
- `src/modules/orgs/actions.ts`
- `src/modules/auth/service.ts` — `requireOrgAccess`, `getCurrentUser`
- `src/app/api/webhooks/clerk/route.ts` — Clerk webhook handler
- `src/app/(app)/orgs/` — org creation and settings UI
- `src/modules/orgs/tests/service.test.ts`
- `src/modules/auth/tests/service.test.ts`
- `tests/integration/orgs/org-isolation.test.ts`

Dependencies: 1.1

---

### 1.3 — audit domain (primitive)

**Acceptance gate:** `createAuditEvent` is callable from any domain; audit events appear in the database with correct orgId, action, entity, and actor fields.

Repo touch points:
- `prisma/schema.prisma` — AuditEvent model
- `prisma/migrations/<ts>_add_audit_events/`
- `src/modules/audit/service.ts` — `createAuditEvent(params)`
- `src/modules/audit/queries.ts`
- `src/modules/audit/types.ts`
- `src/modules/audit/tests/service.test.ts`

Dependencies: 1.1

---

### 1.4 — athletes domain

**Acceptance gate:** User can create an athlete record with profile, school history, and linked advisors. Org isolation is verified in integration tests.

Repo touch points:
- `prisma/schema.prisma` — Athlete, SchoolHistory, AthleteAdvisor, AthleteGuardian models
- `prisma/migrations/<ts>_add_athletes/`
- `src/modules/athletes/queries.ts`
- `src/modules/athletes/service.ts`
- `src/modules/athletes/validators.ts`
- `src/modules/athletes/actions.ts`
- `src/app/(app)/athletes/` — athlete list and detail UI
- `src/modules/athletes/tests/service.test.ts`
- `tests/integration/athletes/org-isolation.test.ts`

Dependencies: 1.2, 1.3

---

### 1.5 — documents domain (upload flow)

**Acceptance gate:** User can upload a document; a pre-signed PUT URL is generated; metadata record is written to the database; document appears in the UI linked to the athlete or deal.

Repo touch points:
- `prisma/schema.prisma` — Document model
- `prisma/migrations/<ts>_add_documents/`
- `src/lib/storage.ts` — S3 client, presigned URL helpers
- `src/modules/documents/queries.ts`
- `src/modules/documents/service.ts` — `generateUploadUrl`, `createDocumentRecord`, `generateDownloadUrl`
- `src/modules/documents/validators.ts`
- `src/modules/documents/actions.ts`
- `src/modules/documents/tests/service.test.ts`
- `tests/integration/documents/upload-flow.test.ts`

Dependencies: 1.2, 1.3

---

### 1.6 — deals domain + workflow (baseline)

**Acceptance gate:** User can open a deal intake form, fill all required fields, attach documents, and advance the deal through status stages (Draft → Review → Needs Info → Ready → Submitted → Revised → Closed).

Repo touch points:
- `prisma/schema.prisma` — Deal, DealDocument, DealRevision, Deliverable models
- `prisma/migrations/<ts>_add_deals/`
- `src/modules/deals/queries.ts`
- `src/modules/deals/service.ts`
- `src/modules/deals/validators.ts`
- `src/modules/deals/actions.ts`
- `src/modules/workflow/service.ts` — status state machine, transition guards
- `src/modules/workflow/types.ts` — DealStatus enum
- `src/app/(app)/deals/` — deal list, intake form, deal detail UI
- `src/modules/deals/tests/service.test.ts`
- `src/modules/workflow/tests/state-machine.test.ts`
- `tests/integration/deals/intake-flow.test.ts`
- `tests/e2e/deals/intake.spec.ts`

Dependencies: 1.4, 1.5

---

### 1.7 — worker bootstrapping

**Acceptance gate:** Worker process starts, connects to pg-boss, registers job handlers, and processes a test job without errors.

Repo touch points:
- `worker/index.ts` — pg-boss setup, handler registration
- `worker/handlers/` — placeholder handler files
- `src/lib/jobs.ts` — pg-boss client and enqueue helpers
- `npm run worker` script in `package.json`

Dependencies: 1.1

---

## Phase 2: Review Layer and Output Layer

**Goal:** End-to-end workflow runs without any spreadsheet dependency. Risk issues block progress. Packets are generated. Exports work.

**PRD sprint window:** Days 31–60
**Done means:** Reviewer can take a deal from intake through risk review to a generated, exportable packet.

### 2.1 — risk domain

**Acceptance gate:** Completeness checks run when a deal enters Review status; issues appear in the UI; reviewer can resolve, dismiss, or add notes; Open issues block transition to Ready.

Repo touch points:
- `prisma/schema.prisma` — RiskIssue model
- `prisma/migrations/<ts>_add_risk_issues/`
- `src/modules/risk/queries.ts`
- `src/modules/risk/service.ts` — `runCompletenessCheck`, `createIssue`, `updateIssueStatus`
- `src/modules/risk/validators.ts`
- `src/modules/risk/actions.ts`
- `src/modules/risk/types.ts` — RiskSeverity, RiskIssueStatus enums
- `src/app/(app)/deals/[id]/risk/` — issue list and reviewer UI
- `src/modules/risk/tests/service.test.ts`
- `tests/integration/risk/completeness-check.test.ts`
- `src/modules/workflow/service.ts` — update Ready guard to check open issues

Dependencies: 1.6

---

### 2.2 — packets domain

**Acceptance gate:** Reviewer can generate a packet; packet includes all deal fields, document list, and issue summary; AI summary is placeholder (manual for now); PDF export job is enqueued and completes.

Repo touch points:
- `prisma/schema.prisma` — Packet, ExportArtifact models
- `prisma/migrations/<ts>_add_packets/`
- `src/modules/packets/queries.ts`
- `src/modules/packets/service.ts` — `generatePacket`, `getPacketSummary`
- `src/modules/packets/actions.ts`
- `src/app/(app)/deals/[id]/packet/` — packet view UI
- `src/modules/packets/tests/service.test.ts`
- `worker/handlers/packet-generate-pdf.ts`

Dependencies: 2.1

---

### 2.3 — exports domain

**Acceptance gate:** User can export a packet to PDF and an audit trail to CSV; download link is a signed S3 URL; export status is surfaced in the UI.

Repo touch points:
- `src/modules/exports/queries.ts`
- `src/modules/exports/service.ts` — `requestExport`, `getExportStatus`, `generateDownloadUrl`
- `src/modules/exports/actions.ts`
- `src/app/(app)/exports/` — export request and download UI
- `worker/handlers/export-generate-csv.ts`
- `worker/handlers/export-generate-pdf.ts`
- `src/modules/exports/tests/service.test.ts`
- `tests/integration/exports/export-flow.test.ts`

Dependencies: 2.2

---

### 2.4 — audit trail UI

**Acceptance gate:** Org member with reviewer or owner role can view a filterable, paginated audit log; events show action, entity, actor, and timestamp.

Repo touch points:
- `src/modules/audit/queries.ts` — audit trail query with org scope, pagination, filter
- `src/modules/audit/actions.ts`
- `src/app/(app)/audit/` — audit log UI
- `src/modules/audit/tests/queries.test.ts`

Dependencies: 1.3

---

### 2.5 — deal revision history

**Acceptance gate:** When a deal is revised, a `DealRevision` snapshot is created; the revision history is viewable in the UI; prior packet version is preserved.

Repo touch points:
- `src/modules/deals/service.ts` — `createRevisionSnapshot`
- `src/app/(app)/deals/[id]/revisions/` — revision history UI
- `tests/integration/deals/revision-cycle.test.ts`
- `tests/e2e/deals/revision.spec.ts`

Dependencies: 1.6, 2.2

---

## Phase 3: Collaboration Layer

**Goal:** Athlete portal is live; athletes can see tasks, upload items, and view their timeline; notifications are sent.

**PRD sprint window:** Days 31–60 (continuation)
**Done means:** Athlete portal is usable independently; advisor and athlete can coordinate without leaving the product.

### 3.1 — tasks domain

**Acceptance gate:** Advisor can create a task and assign it to an athlete or org member; assignee sees the task in their queue; task can be completed with or without a document upload.

Repo touch points:
- `prisma/schema.prisma` — Task model
- `prisma/migrations/<ts>_add_tasks/`
- `src/modules/tasks/queries.ts`
- `src/modules/tasks/service.ts`
- `src/modules/tasks/actions.ts`
- `src/app/(app)/tasks/` — task list UI (advisor view)
- `src/modules/tasks/tests/service.test.ts`

Dependencies: 1.6

---

### 3.2 — athlete portal

**Acceptance gate:** Athlete with ATHLETE role can log in; see only their own athlete record, deal summaries, and pending tasks; upload documents against a task; approve or reject a task action; view their timeline.

Repo touch points:
- `src/app/(portal)/` — athlete portal layout and pages
- `src/app/(portal)/tasks/` — athlete task list
- `src/app/(portal)/deals/` — read-only deal status view
- `src/app/(portal)/timeline/` — athlete timeline view
- `src/modules/auth/service.ts` — ATHLETE role guard
- `tests/e2e/portal/athlete-task-upload.spec.ts`

Dependencies: 3.1, 3.3

---

### 3.3 — timeline domain

**Acceptance gate:** Timeline events are created for deal lifecycle events and school history changes; athlete portal displays a chronological timeline; events are append-only.

Repo touch points:
- `prisma/schema.prisma` — TimelineEvent model
- `prisma/migrations/<ts>_add_timeline/`
- `src/modules/timeline/queries.ts`
- `src/modules/timeline/service.ts` — `createTimelineEvent`, `getAthleteTimeline`
- `src/modules/timeline/actions.ts`
- Calls to `timeline.createTimelineEvent` added to `deals`, `athletes`, `workflow` service files
- `src/modules/timeline/tests/service.test.ts`

Dependencies: 1.4, 1.6

---

### 3.4 — notifications domain

**Acceptance gate:** In-app notifications appear on deal status change and task assignment; email notification is sent for deal status change; notification preferences are respected.

Repo touch points:
- `prisma/schema.prisma` — Notification model
- `prisma/migrations/<ts>_add_notifications/`
- `src/modules/notifications/queries.ts`
- `src/modules/notifications/service.ts`
- `worker/handlers/notification-send-email.ts`
- `src/app/(app)/notifications/` — in-app notification feed UI
- `src/modules/notifications/tests/service.test.ts`

Dependencies: 1.7, 3.1

---

## Phase 4: AI Assist

**Goal:** Pilot users save time through AI-powered extraction and summary generation; AI outputs are cited and auditable; manual fallback always works.

**PRD sprint window:** Days 61–90
**Done means:** Operators report measurable time savings; AI-written fields are visible and overridable; no workflow is blocked by an AI failure.

### 4.1 — ai domain (extraction)

**Acceptance gate:** After document upload, extraction job runs; key contract fields are written back to the deal with `aiExtracted=true` and `sourceSnippet`; extraction failure sets `extractionStatus=FAILED` and leaves fields editable.

Repo touch points:
- `src/modules/ai/service.ts` — `extractClausesFromDocument`, `draftPacketSummary`, `flagRiskIssues`
- `src/modules/ai/types.ts` — `ExtractionResult`, `SummaryDraftResult`
- `src/modules/ai/validators.ts`
- `src/lib/prompt-builder.ts` — structured context assembly before LLM call
- `worker/handlers/document-extract.ts`
- `prisma/schema.prisma` — PromptLog model (optional, for tuning)
- `src/modules/ai/tests/service.test.ts` — mock LLM responses

Dependencies: 1.5, 1.7

---

### 4.2 — ai domain (packet summary + red flags)

**Acceptance gate:** Packet builder requests an AI summary; summary appears with source citations; if AI fails, summary field is blank and manually editable; AI-flagged risk issues appear as distinct from manual issues.

Repo touch points:
- `src/modules/packets/service.ts` — calls `ai.draftPacketSummary`
- `src/modules/risk/service.ts` — accepts AI-flagged issues from `ai.flagRiskIssues`
- `src/app/(app)/deals/[id]/packet/` — summary UI with citation display
- `src/app/(app)/deals/[id]/risk/` — AI vs manual issue distinction in UI
- `src/modules/ai/tests/summary.test.ts`

Dependencies: 4.1, 2.2

---

## Phase 5: Hardening and Pilot-Readiness

**Goal:** Product is stable, tested, and observable enough to onboard design partners with confidence.

**PRD sprint window:** Days 61–90 (continuation)
**Done means:** All P0 E2E tests pass; audit trail is complete; observability is in place; runbook is updated.

### 5.1 — E2E test coverage for P0 paths

Repo touch points:
- `tests/e2e/deals/intake.spec.ts`
- `tests/e2e/deals/revision.spec.ts`
- `tests/e2e/portal/athlete-task-upload.spec.ts`
- `tests/e2e/packets/packet-generate.spec.ts`
- `tests/e2e/exports/pdf-export.spec.ts`

---

### 5.2 — Observability

Repo touch points:
- Structured logging setup in `src/lib/logger.ts`
- Worker error capture and alerting in `worker/index.ts`
- Railway health check endpoint at `src/app/api/health/route.ts`
- Prompt log table and write path in `src/modules/ai/`

---

### 5.3 — Pilot onboarding runbook

Repo touch points:
- `docs/runbooks/pilot-onboarding.md` (new file in Phase 5)

---

## Dependency Graph Summary

```
1.1 Bootstrap
  └─► 1.2 orgs/auth
  │     └─► 1.4 athletes ──────────► 1.6 deals/workflow
  │     └─► 1.5 documents ─────────► 1.6 deals/workflow
  └─► 1.3 audit
  │     └─► (all domains emit audit events)
  └─► 1.7 worker
        └─► 3.4 notifications
        └─► 4.1 ai extraction

1.6 deals ──► 2.1 risk ──► 2.2 packets ──► 2.3 exports
           ──► 2.5 revisions
           ──► 3.1 tasks ──► 3.2 athlete portal
           ──► 3.3 timeline

4.1 ai extraction ──► 4.2 ai summary/flags
```

---

## Acceptance Gates Per Phase

| Phase | Gate |
|---|---|
| Phase 1 done | Design partner can create org, athlete record, and deal; upload documents; move deal through all status stages |
| Phase 2 done | Completeness check runs; risk issues block Ready; packet is generated; PDF and CSV exports work |
| Phase 3 done | Athlete portal is live; athlete can complete tasks and view timeline; notifications are sent |
| Phase 4 done | AI extraction writes fields with citations; manual fallback confirmed working; packet summary is AI-drafted |
| Phase 5 done | All P0 E2E tests pass; audit trail is complete for all P0 flows; product is ready for design partner pilot |

---

## Proposed Build Order

The recommended sequence to begin execution, pending approval:

1. **1.1** — Bootstrap (project setup, Railway, Clerk, Prisma, Docker Compose)
2. **1.3** — Audit primitive (needed by all subsequent domains)
3. **1.2** — orgs + auth
4. **1.4** — athletes
5. **1.5** — documents (upload flow)
6. **1.7** — worker bootstrap
7. **1.6** — deals + workflow state machine
8. **2.1** — risk domain
9. **2.4** — audit trail UI
10. **2.2** — packets
11. **2.3** — exports
12. **2.5** — deal revision history
13. **3.3** — timeline
14. **3.1** — tasks
15. **3.4** — notifications
16. **3.2** — athlete portal
17. **4.1** — AI extraction
18. **4.2** — AI summary and red flags
19. **5.1–5.3** — Hardening, E2E coverage, pilot runbook

**Awaiting approval to begin Phase 1 execution.**

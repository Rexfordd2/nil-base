# NIL Base Agent Guide

## Mission
Build NIL Base as an advisor-side workflow system for NIL deal intake, risk review, packet prep, workflow tracking, export, and portable athlete records.

## Product truth
- Primary buyer: reps, attorneys, collectives, and serious operator-led athlete groups.
- MVP wedge: own the advisor workflow, not a broad athlete marketplace.
- Core workflow: intake -> risk review -> packet prep -> approval tracking -> export.
- AI belongs inside intake, review, and packet generation. Do not build a floating chatbot.
- Design for football, transfer, and associated-entity scenarios first.

## Chosen stack
- Web app: Next.js + TypeScript + App Router.
- UI: Tailwind + shadcn/ui.
- Auth: Clerk with organizations, invitations, and MFA.
- Data: PostgreSQL + Prisma.
- Search and retrieval: Postgres metadata + pgvector only where materially useful.
- File storage: S3-compatible bucket.
- Jobs: pg-boss worker using PostgreSQL.
- Tests: Vitest for unit/integration, Playwright for end-to-end.
- Deploy: Railway for web, worker, and Postgres.

## Architectural shape
Build a modular monolith first. Keep strict domain boundaries from day one so we do not need major rewrites later.

Domains:
- orgs
- auth
- athletes
- deals
- documents
- risk
- workflow
- tasks
- packets
- timeline
- ai
- audit
- exports
- notifications

Each domain should own:
- server actions or route handlers
- schema access layer
- validators
- service layer
- tests
- UI components only if domain-specific

## Non-negotiables
1. No broad refactors. Prefer additive, minimal-scope changes.
2. Never rewrite working code unless there is a failing test, security issue, compliance issue, or explicit instruction.
3. Before coding a feature, create or update a short plan and state touched files.
4. When database schema changes, create additive Prisma migrations. Do not silently break existing data.
5. Every feature needs validation, authorization checks, audit events, and tests.
6. Every status change, file upload, approval, and revision must emit an audit event.
7. Every AI output must cite extracted fields or source snippets when shown to users.
8. If AI extraction fails, the workflow must still work through manual entry.
9. Do not add a new vendor or service unless required and justified in an ADR.
10. Do not implement out-of-scope features: marketplace, social feed, native payments, native mobile apps, broad analytics platform.

## Repo layout
- /docs/prd
- /docs/architecture
- /docs/adrs
- /docs/runbooks
- /src/app
- /src/modules/<domain>
- /src/components
- /src/lib
- /src/generated
- /prisma
- /worker
- /tests/unit
- /tests/integration
- /tests/e2e

## Feature delivery protocol
For every prompt:
1. Restate scope.
2. List files to create or edit.
3. Implement smallest shippable slice.
4. Run typecheck, lint, and relevant tests.
5. Summarize what changed, what is incomplete, and any follow-up prompts.

## Definition of done
A feature is only done when:
- authorization is enforced
- audit events are emitted
- loading and error states exist
- empty states exist
- unit or integration tests exist
- end-to-end coverage exists for critical paths when applicable
- docs are updated if architecture or operations changed

## Prompt handling
If the request is ambiguous, propose the safest interpretation that preserves the PRD. Ask for clarification only if the ambiguity blocks secure implementation.

## Code quality rules
- Prefer server-side validation with zod.
- Prefer composable service functions over giant route handlers.
- Keep modules small.
- Favor explicit types and named return shapes.
- Prefer boring, well-known libraries.
- Keep logs structured.
- Avoid magic strings for workflow states and risk severities.

## Security rules
- Enforce org-level data isolation on every query.
- Sanitize file uploads and store metadata separately from file blobs.
- Do not expose secrets in client code.
- Use signed URLs for document access.
- Apply least privilege for background workers.

## Workflow states
Draft, Review, Needs Info, Ready, Submitted, Revised, Closed.

## Risk issue statuses
Open, Needs Review, Resolved, Dismissed.

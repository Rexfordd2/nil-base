# Developer Workflow Runbook

This document defines how contributors work inside the NIL Base repository. It covers planning gates, module conventions, naming rules, validation/authz/audit/testing checklists, schema migration policy, AI safety rules, and the minimum verification steps required before a feature slice is considered shippable.

---

## Before Writing Any Code

Every feature slice must have a short written plan that answers:

1. What is the exact scope? (one sentence)
2. Which files will be created or edited?
3. What is the smallest testable slice?
4. What are the acceptance criteria?

This plan can be a code comment, a GitHub issue, a PR description, or a doc update — it does not matter as long as it is written before implementation begins and referenced in the PR.

**No PR is merged without a plan statement, even for small changes.**

---

## Repo Layout

```
your-project/
├── AGENTS.md                      # Product and architecture constraints
├── .cursor/rules/                 # Cursor AI agent rules
├── docs/
│   ├── prd/                       # Product requirements documents
│   ├── architecture/              # System overview, domain map, data model, user flows
│   ├── adrs/                      # Architecture decision records
│   ├── runbooks/                  # This file and operational guides
│   └── plan/                      # MVP task graph and build order
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── app/                       # Next.js App Router pages, layouts, route handlers
│   ├── modules/
│   │   ├── orgs/
│   │   ├── auth/
│   │   ├── athletes/
│   │   ├── deals/
│   │   ├── documents/
│   │   ├── risk/
│   │   ├── workflow/
│   │   ├── tasks/
│   │   ├── packets/
│   │   ├── timeline/
│   │   ├── ai/
│   │   ├── audit/
│   │   ├── exports/
│   │   └── notifications/
│   ├── components/                # Shared UI components (not domain-specific)
│   ├── lib/
│   │   ├── db.ts                  # Prisma client singleton
│   │   ├── storage.ts             # S3 client helpers
│   │   ├── jobs.ts                # pg-boss client helpers
│   │   ├── authz.ts               # Role check helpers
│   │   └── errors.ts              # Typed application errors
│   └── generated/                 # Generated types (Prisma, etc.)
├── worker/
│   ├── index.ts                   # Worker entry point
│   └── handlers/                  # One file per job type
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
└── .env.local                     # Never committed; see .env.example
```

---

## Domain Module Conventions

Each domain at `src/modules/<domain>/` must follow this internal layout:

```
src/modules/<domain>/
├── service.ts       # Public API — the ONLY file other domains may import
├── queries.ts       # Prisma queries — private to this domain
├── validators.ts    # Zod schemas — private to this domain
├── types.ts         # Named input/output types — private to this domain
├── actions.ts       # Server actions or route handlers (if applicable)
└── tests/
    ├── service.test.ts
    └── queries.test.ts
```

**Rules:**
- Other domains import only from `service.ts`. Never from `queries.ts`, `validators.ts`, or `types.ts`.
- Shared utilities live in `src/lib/`, not in a domain's service file.
- Domain-specific UI components may live inside the domain folder if tightly coupled; shared UI goes in `src/components/`.

---

## Naming Conventions

| Item | Convention | Example |
|---|---|---|
| Files | kebab-case | `deal-intake-form.tsx` |
| Components | PascalCase | `DealIntakeForm` |
| Service functions | camelCase verb-noun | `createDeal`, `getDealById`, `transitionDealStatus` |
| Types / interfaces | PascalCase | `CreateDealInput`, `DealSummary` |
| Zod schemas | camelCase + Schema suffix | `createDealSchema`, `transitionStatusSchema` |
| Enums | SCREAMING_SNAKE_CASE values | `DealStatus.DRAFT`, `RiskSeverity.HIGH` |
| Audit action strings | dot-delimited entity.action | `deal.status.transitioned`, `document.uploaded` |
| Database tables | snake_case plural | `deals`, `risk_issues`, `audit_events` |
| Environment variables | SCREAMING_SNAKE_CASE | `DATABASE_URL`, `S3_BUCKET` |

**No magic strings for workflow states, risk severities, or job names.** Use enums or constants.

---

## Feature Delivery Checklist

Before opening a PR, every feature slice must satisfy all of the following:

### Validation
- [ ] All user inputs are validated with a zod schema in the domain's `validators.ts`
- [ ] Validation errors return structured error shapes, not unhandled exceptions
- [ ] Server actions validate on the server side, even when client-side validation also exists

### Authorization
- [ ] Every server action and route handler calls `requireOrgAccess(orgId, userId, requiredRole)` before touching data
- [ ] Org ID is included in every Prisma query's WHERE clause
- [ ] Integration test verifies that a cross-org read returns zero results

### Audit Events
- [ ] Every status change emits an `AuditEvent` with before/after state
- [ ] Every file upload emits an `AuditEvent`
- [ ] Every approval and revision action emits an `AuditEvent`
- [ ] Audit events are written in the same transaction as the state change where possible

### Loading and Error States
- [ ] Every async UI operation has a loading state (skeleton or spinner)
- [ ] Every server action failure surfaces a user-readable error message
- [ ] Network errors and validation errors are handled separately in the UI

### Empty States
- [ ] Every list view has an empty state component with a clear call to action
- [ ] Empty states do not show broken layout or "undefined" values

### Tests
- [ ] Unit tests cover service function logic for each branch
- [ ] Integration test covers the happy path end-to-end for the domain
- [ ] Integration test covers the authorization rejection case
- [ ] E2E test covers the critical path if this is a P0 requirement

---

## Schema Migration Policy

1. **Every database change requires a Prisma migration.** Run `npx prisma migrate dev --name <descriptive-name>`.
2. **Migrations are additive only.** Never drop a column, rename a column, or change a column type in a way that breaks existing rows.
3. **To remove a field:** First deprecate it (stop writing to it), then migrate data if necessary, then remove it in a separate migration after confirming no reads reference it.
4. **Migration files are committed.** Never run `prisma db push` in any environment that has real data.
5. **Migration names are descriptive:** `add_deal_revision_table`, `add_ai_extracted_flag_to_documents`.
6. **Never run a destructive migration in production without a backup confirmation.**

---

## AI Safety Rules

1. AI features are embedded inside intake, review, and packet generation — not as a floating chat surface.
2. Every AI-written field is stored with `aiExtracted=true` and a `sourceSnippet` citation.
3. AI-generated risk issues are visually distinct from manual issues in the UI.
4. If an AI job fails, the workflow must remain operable through manual field entry. Do not block a workflow transition on an AI job result.
5. AI job failures set the entity's status field to `FAILED` and emit an audit event — they do not throw unhandled exceptions.
6. Prompt inputs always include structured context from the deal record, athlete record, and document metadata — never raw user-provided text alone.
7. Prompt logs (input, model, output, latency) are stored in a `prompt_logs` table for review and future tuning.
8. No AI vendor is added without an ADR.

---

## Environment Variables

| Variable | Used By | Where to Set |
|---|---|---|
| `DATABASE_URL` | web + worker | Railway (production), `.env.local` (dev) |
| `CLERK_SECRET_KEY` | web | Railway, `.env.local` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | web (client) | Railway, `.env.local` |
| `NEXT_PUBLIC_APP_URL` | web (server actions) | Railway, `.env.local` |
| `CLERK_WEBHOOK_SECRET` | web | Railway, `.env.local` |
| `S3_BUCKET` | web + worker | Railway, `.env.local` |
| `S3_REGION` | web + worker | Railway, `.env.local` |
| `S3_ENDPOINT` | web + worker | Railway (if using R2/MinIO), `.env.local` |
| `AWS_ACCESS_KEY_ID` | web + worker | Railway, `.env.local` |
| `AWS_SECRET_ACCESS_KEY` | web + worker | Railway, `.env.local` |
| `OPENAI_API_KEY` | worker only | Railway, `.env.local` |
| `ANTHROPIC_API_KEY` | worker (optional fallback) | Railway, `.env.local` |

**Never commit `.env.local`.** An `.env.example` file with placeholder values is committed to the repo.
For local development, `.env.local` is the single env source used by web, Prisma scripts, and worker scripts.

---

## Local Development Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template
cp .env.example .env.local
# Fill all required values before running build/migrate/start/worker

# 3. Start local Postgres and MinIO via Docker Compose
docker compose up -d

# 4. Run Prisma migrations
npm run db:migrate

# 5. Start the web process
npm run dev

# 6. In a separate terminal, start the worker
npm run worker
```

`npm run db:*` and `npm run worker` load `.env.local` automatically when present via
`scripts/run-with-optional-local-env.mjs`.

---

## Running Tests

```bash
# Unit and integration tests
npm run test

# Watch mode
npm run test:watch

# E2E tests (requires web process to be running)
npm run test:e2e

# Type check
npm run typecheck

# Lint
npm run lint
```

All four commands must pass before a PR is merged: `typecheck`, `lint`, `test`, and (for P0 features) `test:e2e`.

---

## PR Requirements

- Plan statement in the PR description
- Feature delivery checklist completed
- `npm run typecheck` passes with zero errors
- `npm run lint` passes with zero errors
- `npm run test` passes
- No secrets or API keys committed
- No new vendors introduced without a new ADR
- Migrations are included if schema changed
- Docs updated if architecture or operations changed

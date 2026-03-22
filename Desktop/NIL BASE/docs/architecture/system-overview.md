# System Overview

## Product Mission

NIL Base is an advisor-side workflow system for NIL deal intake, risk review, packet preparation, approval tracking, and portable athlete records. The product is sold to representatives, attorneys, collectives, and operator-led athlete groups, not to athletes directly.

## Architectural Approach

NIL Base is built as a **modular monolith**. Strict domain boundaries are enforced from day one so the codebase can be extracted into services later without a rewrite. All domain modules share a single PostgreSQL database and are deployed as one process on Railway. A separate long-running worker process handles asynchronous jobs via pg-boss.

```
┌──────────────────────────────────────────────────────────────────┐
│                        NIL Base Monolith                         │
│                                                                  │
│  Next.js App Router (src/app)                                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │  Advisor UI  │  │ Athlete Portal│  │  Admin Shell │           │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘           │
│         └─────────────────┴──────────────────┘                  │
│                            │                                     │
│               Domain Modules (src/modules/*)                     │
│  orgs · auth · athletes · deals · documents · risk               │
│  workflow · tasks · packets · timeline · ai                      │
│  audit · exports · notifications                                 │
│                            │                                     │
│  Shared Lib (src/lib)      │                                     │
│  validation · authz · db client · storage client · job client   │
│                            │                                     │
│  Prisma ORM ───────────────┤                                     │
│                            │                                     │
└────────────────────────────┼─────────────────────────────────────┘
                             │
       ┌─────────────────────┼─────────────────────────┐
       │                     │                         │
  PostgreSQL           S3-compatible             pg-boss Worker
  (primary store)       object store            (async jobs)
       │                     │                         │
  Prisma migrations    documents/               OCR · AI extraction
  audit events         packet artifacts         notifications
  pgvector (optional)  signed URLs              export generation
```

## Runtime Components

| Component | Technology | Responsibility |
|---|---|---|
| Web process | Next.js 14+ / App Router | Server-rendered UI, server actions, API route handlers |
| Worker process | Node.js + pg-boss | Async jobs: document processing, AI extraction, exports, notifications |
| Primary database | PostgreSQL (Railway) | Transactional records, audit log, job queue |
| Object store | S3-compatible bucket | Document blobs, generated packet artifacts |
| Auth provider | Clerk | User identity, org membership, invitations, MFA, session tokens |
| Vector index | pgvector extension | Optional: document context retrieval for AI prompts |

## Chosen Stack

| Layer | Choice | Rationale |
|---|---|---|
| Framework | Next.js + TypeScript + App Router | Full-stack, server-first, strong ecosystem |
| UI | Tailwind + shadcn/ui | Consistent, accessible, no runtime overhead |
| Auth | Clerk | Managed org model, MFA, invitations out of the box |
| ORM | Prisma | Type-safe migrations, schema-as-code |
| Database | PostgreSQL | ACID, audit log, pgvector extension |
| File storage | S3-compatible | Signed URL access, separate blob from metadata |
| Job queue | pg-boss | Uses same Postgres connection, no extra broker |
| Testing | Vitest + Playwright | Unit/integration + E2E |
| Deployment | Railway | Managed Postgres, separate web and worker services |

## Domain Modules

Each domain lives at `src/modules/<domain>/` and owns its own:
- `service.ts` — composable service functions
- `actions.ts` or `handlers.ts` — server actions or route handlers
- `queries.ts` — schema access layer (Prisma calls)
- `validators.ts` — zod schemas
- `types.ts` — named input/output shapes
- `tests/` — unit and integration tests
- Domain-specific UI components if needed

Domains do not import each other's `queries.ts` directly. Cross-domain reads are done through the consuming domain's own query layer or via a shared service interface exported from the providing domain.

## Cross-Cutting Concerns

### Authorization
Every server action and route handler checks org membership and role before touching data. Org ID is always scoped on every Prisma query. `src/lib/authz.ts` exposes reusable permission-check helpers.

### Audit
Every status change, file upload, approval, and revision emits an `AuditEvent` record via `src/modules/audit/service.ts`. No domain bypasses this.

### Validation
All inputs are validated with zod before reaching service functions. Schemas live in each domain's `validators.ts`.

### AI Safety
AI extraction is embedded inside intake, review, and packet generation only. All AI outputs include source snippets or extracted field citations. If an AI job fails, the workflow continues via manual entry.

### Error Handling
Background jobs retry with exponential backoff. AI failures return a degraded-mode flag; the UI shows a manual fallback form. Network-level errors are captured by Railway's error tracking.

## Deployment Model

```
Railway project
├── web (Next.js)         ← PORT=3000, reads DATABASE_URL, CLERK_*, S3_*
├── worker (pg-boss)      ← reads DATABASE_URL, S3_*, AI API keys
└── postgres              ← shared by both services
```

Environment secrets are never exposed to client bundles. Signed URLs are generated server-side for all document access.

## Out of Scope for MVP

The following are explicitly excluded and must not be built:

- Marketplace or brand discovery network
- Social feed or creator platform
- Standalone generic AI chatbot surface
- Native payments or escrow rails
- Native mobile apps (iOS, Android)
- Advanced analytics platform
- All-sports or all-geography coverage beyond football, transfer, and associated-entity deals

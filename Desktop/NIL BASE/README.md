# NIL Base

Advisor-side workflow system for NIL deal intake, risk review, packet preparation, approval tracking, and portable athlete records.

**Primary buyers:** Representatives, attorneys, collectives, and operator-led athlete groups.
**MVP wedge:** Own the advisor workflow before broadening into a data or platform business.
**Core workflow:** Intake → Risk Review → Packet Prep → Approval Tracking → Export.

---

## Launch Status

NIL Base is currently configured for a **narrow private beta launch** around:

- Advisor-first intake and deal workflow
- Red-flag handling and revision control foundations
- Activity logging and org-scoped auditability
- Portable athlete record continuity
- Athlete portal task handoff

This is not a broad marketplace or athlete social app. AI is embedded as workflow copilot support,
not the headline product.

See `LAUNCH_AUDIT.md` for current ship/defer decisions.

The following are permanently out of scope for the MVP:
- Marketplace or brand discovery network
- Social feed or creator platform
- Standalone AI chatbot
- Native payments or escrow
- Native mobile apps
- Advanced analytics platform

---

## Local Development Setup

### Prerequisites
- Node.js ≥ 20
- Docker Desktop (for local Postgres and MinIO)

### Steps

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template (single local source of truth)
cp .env.example .env.local
# Fill every required value in .env.local before running build/migrate/start/worker.
# Local scripts that need env vars (Prisma + worker) load .env.local automatically.

# 3. Start local infrastructure
docker compose up -d

# 4. Generate Prisma client (after schema is populated in Phase 1.2)
npm run db:generate

# 5. Run migrations
npm run db:migrate

# 6. Seed the database (optional, after Phase 1.2 seed data is added)
npm run db:seed

# 7. Start the web process
npm run dev

# 8. In a separate terminal, start the worker
npm run worker
```

The web app runs at http://localhost:3000.

### Local env contract

- Use `.env.local` as the only local env file for app + Prisma CLI + worker.
- `next build`, `next dev`, and `next start` read `.env.local` through Next.js env loading.
- `npm run db:*` and `npm run worker` load `.env.local` automatically when present via `scripts/run-with-optional-local-env.mjs`.
- `.env` is not required for local bootstrap.

---

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint (zero warnings policy) |
| `npm run typecheck` | TypeScript strict check |
| `npm run test` | Vitest unit + integration tests |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run worker` | Start the pg-boss background worker |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:migrate` | Create and apply a new migration |
| `npm run db:migrate:deploy` | Apply migrations in production (CI/Railway) |
| `npm run db:seed` | Run the seed script |
| `npm run db:studio` | Open Prisma Studio |

---

## Workspace Structure

```
nil-base/
├── AGENTS.md               # Product and architecture constraints (binding)
├── docs/
│   ├── prd/                # Product requirements
│   ├── architecture/       # System overview, domain map, data model, user flows
│   ├── adrs/               # Architecture decision records
│   ├── runbooks/           # Developer workflow and operational guides
│   └── plan/               # MVP task graph and phased build order
├── prisma/
│   ├── schema.prisma       # Prisma schema (models added per phase)
│   └── seed.ts             # Local development seed data
├── src/
│   ├── app/                # Next.js App Router (pages, layouts, API routes)
│   ├── components/         # Shared UI components (not domain-specific)
│   ├── lib/                # Shared infrastructure adapters (NOT a lib dumping ground)
│   │   ├── auth/           # Clerk adapter — the ONLY place Clerk is imported
│   │   ├── permissions/    # Role hierarchy and canPerform() helper
│   │   ├── database/       # Prisma client singleton
│   │   ├── storage/        # S3-compatible storage adapter
│   │   ├── jobs/           # pg-boss job enqueue helpers
│   │   ├── observability/  # Structured logger
│   │   ├── env.ts          # Environment variable validation (t3-env)
│   │   └── errors.ts       # Typed application error classes
│   ├── modules/            # Domain modules (the product logic lives here)
│   │   ├── orgs/
│   │   ├── users-and-membership/
│   │   ├── athletes/
│   │   ├── deals/
│   │   ├── deal-documents/
│   │   ├── workflow/
│   │   ├── review/
│   │   ├── packet-builder/
│   │   ├── exports/
│   │   ├── portal/
│   │   ├── audit/
│   │   └── ai-assist/
│   ├── generated/          # Generated Prisma client (never committed)
│   └── test/               # Vitest global setup
├── worker/
│   ├── index.ts            # Worker entry point (pg-boss)
│   └── handlers/           # One file per background job type
├── tests/
│   ├── unit/               # Unit tests (can run without a database)
│   ├── integration/        # Integration tests (require a test database)
│   └── e2e/                # Playwright end-to-end tests
└── docker-compose.yml      # Local Postgres + MinIO
```

---

## Module Boundary Rules

These rules are binding. Violations will be caught in code review.

1. **Each domain module lives at `src/modules/<domain>/`.**

2. **Other modules import ONLY from a module's `index.ts`.** Never from:
   - `service.ts`, `queries.ts`, `validators.ts`, `types.ts`, or `actions.ts` directly.

3. **Business modules do not import from `@clerk/nextjs`, `@aws-sdk`, or `pg-boss` directly.**
   Use the adapters in `src/lib/auth/`, `src/lib/storage/`, and `src/lib/jobs/` instead.

4. **UI components do not call storage or job adapters.**
   Storage and jobs are called from server actions and route handlers only.

5. **Every domain query includes `orgId` in its WHERE clause.**
   Cross-org data access is a security violation.

6. **`createAuditEvent` from `@/modules/audit` is called after every state change, file upload, approval, and revision.**

7. **`requireOrgAccess` from `@/lib/auth` is called at the top of every server action and route handler.**

8. **All inputs are validated with zod schemas before reaching service functions.**

### Domain internal layout (per module)
```
src/modules/<domain>/
├── index.ts       ← PUBLIC API — only file other modules may import
├── service.ts     ← composable service functions (private)
├── queries.ts     ← Prisma queries (private, orgId required)
├── validators.ts  ← zod schemas (private)
├── types.ts       ← named input/output types (private)
├── actions.ts     ← Next.js server actions (private)
└── README.md      ← what this module owns and its task graph step
```

---

## Architecture

See [docs/architecture/system-overview.md](docs/architecture/system-overview.md) for the full system diagram.

Key decisions:
- **Modular monolith first** — see [ADR-001](docs/adrs/ADR-001-modular-monolith.md)
- **Clerk for auth/orgs, S3 for storage, pg-boss for jobs** — see [ADR-002](docs/adrs/ADR-002-auth-storage-jobs.md)
- **Single Railway project** with separate web, worker, and Postgres services

---

## Launch Focus

Launch scope prioritizes one credible wedge:

- intake deals
- identify red flags
- prepare evidence packets
- manage revisions
- document approvals
- preserve portable athlete records across recruiting and transfer changes

Anything outside that wedge should be treated as deferred or private-beta only until proven.

# ADR-001: Build a Modular Monolith First

**Status:** Accepted
**Date:** March 2026
**Deciders:** NIL Base founding team

---

## Context

NIL Base is starting from zero with an unknown exact domain boundary shape, a small initial team, a 90-day pilot delivery target, and no paying customers yet. The product covers a bounded set of interconnected workflows (intake → risk → packet → export), where data is highly relational across domains.

Two architectural patterns were seriously considered:

1. **Microservices from day one** — separate deployable services per domain
2. **Modular monolith** — one deployable process with strict in-process domain separation

A third option, a traditional unstructured monolith, was rejected immediately because it creates the exact rewrite risk we want to avoid.

---

## Decision

Build a **modular monolith**: a single Next.js web process and a single pg-boss worker process, sharing one PostgreSQL database, with strict in-process domain module boundaries enforced by code conventions and integration tests.

---

## Rationale

### Why not microservices from day one?

| Concern | Reality at this stage |
|---|---|
| Network latency | All workflow steps span multiple domains; serialized HTTP hops would add latency and failure points |
| Operational overhead | Each service needs its own deploy pipeline, health checks, secret management, and observability |
| Domain boundaries are not yet stable | Boundaries are hypothesis-based; premature service cuts cause painful cross-service refactors |
| Team size | A small team cannot maintain independent service release cadences |
| Distributed transactions | Status transitions, audit events, and notification dispatch must be atomic; distributed sagas add complexity with no current benefit |

### Why a modular monolith works here

- **Strict domain modules** inside one process behave like services for code organization and boundary enforcement.
- **Prisma schema** provides the data contract; domain queries can be extracted to a separate DB schema prefix later.
- **Domain-to-domain calls** are typed in-process function calls. Extracting to a service later means swapping a function call for an HTTP client call — a mechanical change, not a redesign.
- **pg-boss worker** is already a separate process, establishing the pattern for async work without distributed state.

---

## Domain Packaging Rules

These rules are enforced by convention and integration tests:

1. Each domain lives at `src/modules/<domain>/`.
2. A domain exposes a public API via its `service.ts` — this is the only file other domains may import.
3. Domains do **not** import each other's `queries.ts`, `validators.ts`, or `types.ts` directly.
4. Shared primitives (auth helpers, db client, zod base types, audit service) live in `src/lib/`.
5. Cross-domain data reads go through the target domain's service function, not a raw Prisma query.
6. Every domain enforces `orgId` scoping inside its own `queries.ts`. No domain trusts another's scoping.

---

## Avoiding Accidental Distributed Complexity

The following patterns are explicitly banned in the MVP:

- Event buses or message queues for in-request domain coordination (use direct service calls)
- Cross-domain HTTP calls within the web process
- Saga orchestrators for deal status transitions (use a service function with a transaction)
- Shared mutable state outside the database

The **only async boundary** is between the web process and the worker process, which communicates exclusively through the `pg_boss` jobs table in PostgreSQL.

---

## Consequences

### Positive
- Single deploy unit; Railway manages one web service and one worker
- Straightforward local development: `next dev` + `tsx worker/index.ts`
- Atomic database transactions across domain service calls
- Easy integration testing with a single test database
- Boundaries are enforced in code review without tooling complexity

### Negative / Risks
- A single slow query or unhandled exception can affect all domains (mitigated by React Suspense boundaries, error handlers, and structured logging)
- Shared database schema means a bad migration affects all domains (mitigated by additive-only migration policy)
- Scaling a hot domain requires scaling the whole process (acceptable at MVP scale; extract only if a specific domain proves the bottleneck)

### Migration Path to Services (if ever needed)
1. Identify the domain generating the bottleneck.
2. Move that domain's Prisma models to a dedicated PostgreSQL schema prefix.
3. Swap in-process service calls for HTTP client calls with the same typed interface.
4. Deploy the extracted domain as a separate Railway service.

No other domain needs to change because the public interface was always `service.ts`.

---

## Review Trigger

Revisit this decision if:
- A single domain requires independent deploy cadence due to regulatory or security isolation
- Team grows beyond ~8 engineers working on overlapping domains
- A specific domain shows >50 ms p95 latency at more than 100 concurrent org sessions

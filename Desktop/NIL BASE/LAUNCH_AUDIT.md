# NIL Base Launch Audit

## App Architecture
- Next.js App Router app with Clerk auth, Prisma/Postgres, S3-compatible storage, and pg-boss worker.
- Product is split into route groups:
  - public marketing + auth at `/`, `/sign-in`, `/sign-up`
  - advisor dashboard at `/dashboard/*`
  - athlete portal at `/portal/*`
- Domain logic is mostly modularized in `src/modules/*` with service/query/validator patterns.

## What Exists
- **Auth + org context:** Clerk sign-in/sign-up, onboarding, org selection, org-gated dashboard layouts.
- **Core data model:** rich Prisma schema for orgs, athletes, deals, review issues, packets, revisions, portal tasks, audit trail, notifications, AI runs.
- **Core workflow foundations:** athlete CRUD, deal CRUD, document upload flow, status transitions, notifications, portal task completion, audit/timeline primitives.
- **Worker process:** pg-boss worker with document extraction + packet summary handlers and startup env guard.
- **Operational docs:** deployment runbook and release docs pointing to Railway + Postgres + worker split.

## What Is Broken or Risky
- `/api/health` is intended for deployment probes but middleware currently protects all API routes except webhooks.
- Top-level README is stale ("bootstrap only") and contradicts implemented code.
- Dashboard primary route and several surfaces are demo-heavy (`demo-data`) and can look like fake depth for production buyers.
- Benchmarks/demo routes include explicit demo language that weakens launch credibility.
- Route-level product copy and labels are not fully aligned to a narrow advisor-first wedge.
- Mixed CTA language ("Book a call", "Book a Clearance Review", sign-up links) creates funnel ambiguity.

## What Is Missing for Launch
- Focused launch messaging pages beyond the home page (`/product`, `/how-it-works`, buyer-segment page, booking/waitlist page).
- A single release checklist and explicit deploy order document for immediate publish.
- Launch-ready copy assets for outbound + launch post.
- Explicit defer/hide decisions documented for non-core/demo surfaces.

## Deployment Targets and Runtime Assumptions
- Intended deploy target is Railway (web + worker + Postgres), with `/api/health` as health endpoint.
- Local dev expects Docker Compose (Postgres + MinIO) and `.env.local`.
- Build and worker scripts require env validation (build-time + runtime + worker startup checks).

## Can Ship Now (After Narrowing/Polish)
- Advisor-first workflow core:
  - Intake
  - Athlete/deal record management
  - Documented status changes and notifications
  - Athlete portal task handoff
  - Org-level authz boundaries + auditability primitives
- Marketing site as a focused B2B ops product with clear buyer language.

## Must Be Hidden, Stubbed, or Deferred
- Demo narrative surfaces and benchmark/comps storytelling should be removed from primary nav.
- Any route currently powered by fixed demo data should be relabeled honestly or stubbed as private beta.
- Non-implemented worker jobs (PDF export, CSV worker export, email notifications) should remain explicitly deferred.

## Ship Recommendation
- **Ship decision:** `GO` for a narrow launch slice after copy/nav hardening, demo-surface de-emphasis, and production checks pass.
- **Launch posture:** private beta with controlled onboarding for reps, attorneys, collectives, and operator-led groups.

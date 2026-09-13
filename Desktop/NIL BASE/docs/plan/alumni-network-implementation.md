# Alumni Network implementation plan — 2026-09-11

## Scope and evidence

Extend the existing advisor-side NIL Base modular monolith with a private, organization-scoped Alumni Network. Keep program giving, career/mentoring, NIL agreements and in-kind/service support distinct. Operators coordinate consenting contacts; this is not a public marketplace or a payment processor.

Verified live health: nilbase.io/api/health returned HTTP 200, mode=demo, db=mocked at 2026-09-11T21:30Z. Remote main is 7ff33b5ca0dcc5855bb616a20abc7e980c1f4ee2. Cursor reports uncommitted local work unavailable here. Work on codex/alumni-network-20260911; do not overwrite, merge, migrate or deploy the founder's local/production state.

## Planned files

- prisma/schema.prisma and one additive migration: programs, supporters, opportunities, activities, tenant-constrained relations.
- src/modules/alumni-network/{catalog,validators,access,queries,service,actions,index}.ts.
- src/modules/audit/transactional.ts: strict audit writes used by this module, with typed human/system actors.
- src/modules/deals/alumni-intake.ts: create a draft through the deals domain in the same transaction as its originating opportunity link.
- src/components/alumni-network/_ and src/app/(dashboard)/dashboard/alumni-network/_.
- src/components/operator-sidebar.tsx and src/components/app-shell.tsx: navigation only.
- tests/unit/modules/alumni-network/\*, tests/database/alumni-network.test.ts and browser verification where supported.
- docs/research/alumni-network-strategy-2026-09-11.md; docs/runbooks/alumni-network.md.
- .github/workflows/alumni-network.yml: isolated PostgreSQL CI, synthetic inputs, no production secrets.

## Acceptance

Server-side validation and authenticated membership checks; no member/tenant identifiers trusted from forms. OWNER/ADVISOR manage, REVIEWER can review, VIEWER can read, ATHLETE cannot access the operator directory. Same-transaction audit; rollback on audit failure. Review history and optimistic concurrency. Program destinations require recorded verification; give links open externally and cannot imply paid/tax deductible. NIL handoff produces DRAFT only, requires scoped adult athlete selection and recorded permission. Every category includes its own review checklist. No automated outreach, payments, public directory or Roster canary changes.

## Verification boundary

Local runtime is disconnected. Use GitHub CI if permitted and available; report observed results separately from static review. Authenticated browser acceptance with real Clerk accounts is a separate deployment check. No production readiness claim. Global existing webhook/audit and PDF gaps remain separate work.

## Patch kit revision 2

Scope: a focused workflow overview, editable consenting-adult contacts with optimistic concurrency, and an integration kit carrying source plus fresh/upgrade patches. This is the internal coordinator module, not an alumni self-service or payment launch.

Touched files: alumni module queries/services/validators/actions, an overview component and route, a contact form and edit route, network navigation, Prisma schema plus a new additive contact-revision migration, focused tests, and integration/verification docs. Preserve the first migration for anyone who already applied v1. Keep the supplied v1 tree as the upgrade baseline. Include a synthetic visual preview clearly separated from authenticated acceptance.

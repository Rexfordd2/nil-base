# Functional demo release packet — November 7, 2026

This packet is for a later production decision. It does not approve a production deploy.

## Source

- Workspace branch before this work: `cursor/foundation-recovery-20260912`
- Commit created for this work: see the implementation commit on `cursor/functional-demo-20261107`
- Live site checked on 2026-11-07: `https://nilbase.io/demo` still renders the static “Advisor workflow overview” table. That page is not this interactive demo.
- A Vercel production deployment SHA was not read from the Vercel API in this session. A READY deployment was not treated as proof.

## What was completed

- Cited rule register and pain-point map in `docs/research/`.
- Deterministic guidance engine used by the demo and the authenticated deal check. Division I NIL Go timing is not applied to high school, NAIA, Division II, or Division III.
- Public `/demo` simulation with three fictional scenarios, role views, editable terms, revision flow, evidence packet, deliverables, mock payment records, session persistence, and reset. No organization database writes.
- Authenticated pathway, activity, and guardian pages. Guardian access requires a linked user, an explicit grant, a matching scope, and a known date of birth.
- Compliance queue and deal-check page. Official clearance is a separate field and is rejected without a reference, an evidence note, and an attestation.
- Additive migration `20261107181500_family_pathway_and_clearance`. It was not applied to production.

## What is deferred

- NIL Go submission, payments, email, and PDF export.
- A hosted preview deployment. Local Playwright passed. `https://nilbase.io/demo` was not updated.
- Applying the new migration to any shared database.
- NJCAA primary bylaws, the full 2026-27 CIF Constitution, and a resolved reading of the CSC opt-in sentences.
- Market-rate NIL valuation.

## Tests actually run

- `npx tsc --noEmit --incremental false`: passed.
- ESLint on the new guidance, pathway, demo, and portal files: passed with zero warnings.
- `npx vitest run`: 43 files, 531 tests, 0 failures. These integration tests use mocks. `npm run test:database` was not run against PostgreSQL.
- Playwright: `tests/e2e/smoke.spec.ts` and `tests/e2e/demo.spec.ts`, 3 tests, 0 failures. The demo test edited a term, opened the parent tasks, requested a revision, saved a response into the packet, reloaded, and reset. It asserted no request to deal, athlete, organization, or dashboard APIs.

## Tenant and demo separation

- Demo state is `sessionStorage` key `nilbase.simulated-demo.v1`. The serialized initial bundle has no `organizationId`.
- The demo reducer cannot record “officially cleared” without a reference, a note, and an attestation, and even then the result stays in the browser.
- Guardian and pathway services query with the organization scope. The guardian deal list is limited to the authorized athlete.
- Unknown date of birth never grants guardian access. A minor-guardian scope does not open an adult record.

## Runtime requirements

- Web: Next.js, Clerk in authenticated mode. `/demo` is already a public route in `src/proxy.ts`.
- Database: PostgreSQL. Deploy the additive migration before opening `/portal/pathway`, `/dashboard/compliance`, or the deal-check page. Existing deal rows stay valid because deal status values were not renamed.
- Storage: unchanged. The demo does not upload files. Real documents still use signed URLs.
- Worker: unchanged. Document extraction and packet summary still require an AI key. The new checklist does not call a model, so an AI outage does not block it.
- Demo data must not be pointed at the production database. Do not set a demo tenant that can read real organizations.

## Rollback

- Application: deploy the previous Vercel or Railway build. The previous public `/demo` behavior is the static overview or the athlete redirect, depending on which build is current.
- Database: the new tables and columns are additive. Rolling the app back does not require dropping them. Do not run `prisma migrate reset`. If the new tables must be removed, write a reviewed down migration after confirming no production rows were written.
- Do not roll back by deleting `deal_status` values. This change did not add or remove those values.

## Production decision

**NO-GO.** Do not promote this to `nilbase.io` until:

1. The migration is applied to a copy of production data and the authenticated pathway, guardian denial, and compliance queue are exercised with two real organizations.
2. A preview URL is opened and the Playwright demo journey is repeated there.
3. The founder approves the production release.

# Alumni Network pilot operations and release gates

Updated September 12, 2026. Implementation branch: `codex/alumni-network-20260911`.

## Current release state

Code is prepared for review on a separate branch. The live `nilbase.io` health endpoint was independently observed in demo mode on September 11. This change is not a production deployment or a university-readiness certification. The feature is off by default.

Cursor's local uncommitted work is not included. Preserve it and reconcile it with this branch before merging. Do not reset, clean, force-push or deploy over that working tree. The remote repository root includes `Desktop/NIL BASE`; application commands run inside that directory. The CI workflow belongs at the repository root `.github/workflows/alumni-network.yml`.

## Implementation contract

Routes: `/dashboard/alumni-network`, `/new`, `/directory`, and `/[opportunityId]` under that root.

Permissions: OWNER and ADVISOR coordinate; OWNER and REVIEWER review; VIEWER reads. ATHLETE has no access to the private staff directory. All service entry points require a live Clerk session, enabled organization and membership. Writes recheck membership inside a serializable transaction. Contacts are records, not user accounts.

States: draft → review → ready or needs information. An operator may revise unlinked drafts or needs-information offers. Revisions preserve audit snapshots and require subsequent review. Ready offers must return through review/needs-information before revision. Linked deals retain their existing deal review process. Close/reopen is explicit. Stale versions fail rather than silently replacing another review.

Giving destinations require an authorized reviewer to identify the actual recipient and record evidence of its official HTTPS destination. A link validation is not proof of legitimacy. No service fetches arbitrary URLs or processes a payment. Pledges are separate from operator-recorded receipt evidence; neither is automatic bank reconciliation. External documents must use institution-approved permissions and retention. Do not put secret-bearing signed URLs into the directory.

Job/mentoring activities require a selected active adult contact and permission confirmation. Record adult eligibility and consent in the contact note before use. The app has no independent identity/age verification for alumni contacts. Existing athlete DOB is checked before a NIL draft handoff. No automated messages or resume distribution occur.

Records are scoped to one organization. There is no public cross-school directory. Archiving removes a supporter from new coordination; it is not erasure of historical audit records. Institution-approved retention, correction, access requests and erasure procedures remain a deployment requirement. Directory reads are capped at 500 programs/contacts and opportunity pages at 30 rows; this pilot is not a large-scale search service.

## Before enabling any organization

1. Review the code against Cursor's preserved local changes and resolve the existing audit/outbox and Clerk delivery/recovery P0 defects. This branch's strict audit helper is used by the new module only; legacy workers have not been migrated.
2. Review and apply the additive migration in an isolated staging environment. The migration creates five tables and compound tenant keys and adds a compound key to deals. Assess index-lock/runtime impact against realistic volume. Use normal backup and migration procedures; no destructive reset is required.
3. Verify real Clerk login, organization selection, membership changes/revocation and feature access. Demo bypass must never satisfy `requireLiveSession`. Neither a seeded session nor the stubbed identity in database tests proves this.
4. Complete real database tests and the signed-in browser scenarios below. Establish agreed institutional policies, reviewer ownership, external giving destinations and consent/retention handling.
5. Set `ALUMNI_NETWORK_ENABLED=true` and `ALUMNI_NETWORK_ORG_IDS` to a comma-separated list of authorized **internal organization UUIDs** in the selected staging/pilot environment. These are server flags, not browser inputs. Do not use a wildcard. No environment file or production value is changed by this branch.
6. Create synthetic program/contact/offer records in staging first. Add live contacts only under the institution's authorization and remove test data through its normal process.

Rollback: turn the feature flag off and deploy that configuration. Preserve tables and evidence for review; do not drop tables or erase records as an incident shortcut. Existing deal drafts already created remain in the deal workflow and need their own owner.

## Automated verification

The usual `npm test` suite uses mocks, including tests called integration tests. Report it separately from the database suite. `npm run typecheck` and `npm run lint` are required. Lint can use `SKIP_ENV_VALIDATION=1` for static analysis without loading application secrets. A build with synthetic test credentials validates compilation only.

The dedicated database suite uses PostgreSQL 16 in GitHub Actions and synthetic records. It stubs only the external identity boundary. Its checks cover persistence, tenant constraints, role rechecking, revision conflicts, rollback after a real audit failure, valid system audit actors, giving evidence, permissioned participant outcomes, draft handoff, minors and withdrawal.

For a developer-owned disposable database only:

```sh
export ALUMNI_DATABASE_TEST=1
export ALUMNI_TEST_DATABASE_URL='postgresql://alumni_test:alumni_test@127.0.0.1:5432/alumni_network_test'
DATABASE_URL="$ALUMNI_TEST_DATABASE_URL" npx --no-install prisma migrate deploy
npx --no-install vitest run --config vitest.database.config.ts
```

The test config rejects non-local hosts and a database name other than `alumni_network_test`, and never falls back to the application's `DATABASE_URL`. The database tests deliberately create a short-lived test trigger to fail an audit insert and prove rollback. They do not belong on an application or production database. A fresh disposable database should be used for each run.

## Signed-in browser acceptance still required

Use institution-authorized staging users, not an authentication bypass.

- OWNER: add program and consenting adult employer/alum; refresh and confirm persistence; filter by preferred program and expertise; create a job; request review.
- REVIEWER: return it for more information; OWNER corrects it; REVIEWER records dated policy and marks ready. A stale second tab must not overwrite the review.
- OWNER: record a participant-authorized introduction, interview and placement. Confirm the participant and activity survive reload and show to another authorized staff user.
- Giving: ready fails before recipient verification; verified institutional destination opens externally; pledge and receipt remain visibly distinct; no payment-success claim appears merely from recording a note.
- NIL: draft creation fails for a foreign-organization or under-18 athlete; authorized adult handoff creates one draft with one initial deliverable and a review issue; retry opens that same draft.
- VIEWER: no mutation controls and direct mutation attempts fail. ATHLETE and users outside the allowlist cannot access the network. Test direct URL entry, not just hidden navigation.
- Withdrawal: archive contact; verify new offers/introductions/handoffs are blocked while permitted history remains.
- Verify keyboard operation, visible focus, labeled fields, error announcements, empty/loading states and mobile layout. Check real external-link access permissions.

## Open limitations

No alumni self-service portal, native donations/payments, CRM sync, automated tax receipts, NIL Go submission, Roster integration, youth guardian workflow, AI matching or automated outreach. Existing PDF export/extraction and unsupported AI citation issues are not repaired here. No runtime performance benchmark, penetration test, institutional privacy approval or authenticated end-to-end pass is claimed.

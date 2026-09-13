# Alumni Network module v2 — integration and scope

This revision builds on the 33-file September 12 review bundle. It adds an operational overview, support-area filtering, contact revisions and an explicit staff-recorded adult-consent attestation. It remains a private coordinator module in NIL Base's existing Next.js/Clerk/Prisma architecture.

## Routes

- `/dashboard/alumni-network/overview`: counts, four support areas, review queue and recorded outcome counts.
- `/dashboard/alumni-network`: searchable/filterable opportunities.
- `/dashboard/alumni-network/new`: new offer.
- `/dashboard/alumni-network/directory`: programs and consenting adult contacts.
- `/dashboard/alumni-network/directory/[supporterId]/edit`: contact and program-preference revisions.
- `/dashboard/alumni-network/[opportunityId]`: offer, review, revisions, activity and draft-deal handoff.

All routes inherit the authenticated feature/tenant boundary. Manage controls are shown only to OWNER/ADVISOR; backend authorization still decides every mutation. Program-giving review is reserved to the existing reviewer roles. Existing global identity recovery defects remain a release dependency.

## New schema change

The original `20260911220000_alumni_network` migration is preserved. A second additive migration, `20260912230000_alumni_contact_revisions`, adds a revision counter and nullable `adultAttestedAt` to contacts.

Existing contacts receive no invented adult/consent attestation. Staff must record one through the edit form before using them for new opportunities, readiness transitions, introductions/outcomes or new NIL handoff. The application records an operator attestation, not independently verified age or affiliation. Consent-note changes record a new consent date; unrelated profile edits preserve the original date. Archive increments the revision and continues to block new coordination.

Contact and preference edits run in the same serializable transaction as their audit entry. Stale edits fail. The audit records revision/consent/preference metadata; it is not a full historical copy of all contact profile text. Historical audit retention and privacy processes are institution-controlled deployment requirements.

## Overview semantics

Counts are read from the database in a consistent read transaction, scoped to the organization. Open opportunity counts exclude closed offers and archived offerors. Outcome counts describe activity entries, which can repeat for the same person or offer; they are not unique placements or independently verified impact. Pledges and receipt records remain separate. No revenue, bank settlement or tax-deductibility total is inferred.

## Integration kit

The kit carries source files for review, a full fresh-install application patch, an upgrade patch from the earlier bundle, a separate repository-root CI workflow patch and a read-only compatibility checker. Run the checker with the real application directory. It discovers the actual Git root and supports layouts other than Desktop/NIL BASE.

Choose either the fresh application patch or the v1 upgrade application patch. Never apply both. Use the workflow patch only when the checker says it is missing and applicable. The script never edits files, changes branches, reads environment files, migrates a database or uploads anything. Successful context checks still require review of any local modifications.

Source snapshots are reference material, not instructions to overwrite whole files. In particular, merge schema/navigation changes through the patch and preserve local modifications. The checker's exact-hash comparisons can identify already-matching target files; divergent or partly applied code needs reconciliation in an isolated worktree.

## Pilot boundaries

Default feature flags remain off. No public directory, alumni login provisioning, automated messaging, native payments, NIL Go submission, Roster bridge, youth direct coordination or AI matching is added. The original audit/outbox, Clerk recovery, PDF and citation gaps remain outside this module patch.

The visual preview is an offline synthetic render of the actual overview/contact components. Its links and submit actions are intercepted; it has no auth or persistence. It demonstrates the design, not a signed-in acceptance pass.

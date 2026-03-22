# Module: orgs

**Task graph step:** Phase 1 / step 1.2
**Status:** Stub — not implemented

## Owns
- Organization records, billing plan, configuration
- Org-level role assignments (OWNER, ADVISOR, REVIEWER, VIEWER, ATHLETE)
- Invitation lifecycle (PENDING, ACCEPTED, REVOKED)
- Notification preference settings per org

## Public API (`index.ts`)
- `createOrg(input)` — creates an org and assigns the creator as OWNER
- `inviteMember(input)` — sends an invitation email via the notifications module
- `getOrgById(orgId)` — returns org summary (requires org membership)

## Boundary rules
- Imports from: `@/lib/database`, `@/lib/auth`, `@/lib/permissions`, `@/modules/audit`
- Exports to: all other domains (every domain passes orgId for tenant scoping)
- Must NOT import from: any other domain's `queries.ts` or `validators.ts`

## Acceptance criteria (Phase 1 / step 1.2)
- User can create an org and become its OWNER
- OWNER can invite teammates by email with a role
- Invited user can accept the invitation
- Role checks reject under-privileged actions
- Org isolation verified by integration tests

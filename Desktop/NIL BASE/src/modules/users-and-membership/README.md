# Module: users-and-membership

**Task graph step:** Phase 1 / step 1.2
**Status:** Stub — not implemented

## Owns
- User records (synced from Clerk via webhooks)
- OrgMembership records (orgId + userId + role)
- Invitation lifecycle queries

## Public API
- `upsertUserFromClerk(input)` — called by Clerk webhook handler on user.created / user.updated
- `getMembershipForOrg(orgId, userId)` — used by the auth adapter for role resolution
- `setMemberRole(orgId, userId, role)` — called by the orgs module when a role changes

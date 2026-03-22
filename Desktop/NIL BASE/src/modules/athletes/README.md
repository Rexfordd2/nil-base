# Module: athletes

**Task graph step:** Phase 1 / step 1.4
**Status:** Stub — not implemented

## Owns
- Athlete profile, school history, advisors, guardians, notes, file attachments

## Public API
- `createAthlete(input)` — creates an athlete record scoped to an org
- `getAthleteById(athleteId, orgId)` — returns athlete or null (org-scoped)
- `listAthletes(orgId)` — returns all athletes for an org

## Boundary rules
- Emits audit events via `@/modules/audit`
- Emits timeline events via `@/modules/workflow` (school changes)
- Must NOT read deal data directly — deals reference athletes, not the other way

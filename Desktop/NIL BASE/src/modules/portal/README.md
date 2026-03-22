# Module: portal

**Task graph step:** Phase 3 / step 3.2
**Status:** Stub — not implemented

## Owns
- Athlete-facing task queue view
- Read-only deal status view for athletes
- Task completion with optional document upload
- Approval and rejection of task actions

## Critical auth rule
- Every function in this module enforces ATHLETE role
- An athlete may ONLY see their own records — no cross-athlete data access ever

# Module: workflow

**Task graph step:** Phase 1 / step 1.6
**Status:** Stub — not implemented

## Owns
- Deal status state machine (valid transitions, guards)
- Status constants and VALID_TRANSITIONS map

## Guards (implemented in Phase 2)
- REVIEW → READY: blocked if any Open risk issues remain
- READY → SUBMITTED: blocked if no packet has been generated

## Boundary rules
- Called BY the deals module when a status change is requested
- Reads risk issue counts from `@/modules/review` to enforce READY guard
- Emits audit events via `@/modules/audit` with before/after state

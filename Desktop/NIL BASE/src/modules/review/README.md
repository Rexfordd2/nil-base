# Module: review

**Task graph step:** Phase 2 / step 2.1
**Status:** Stub — not implemented

## Owns
- Risk issue records (type, severity, status, reviewer, resolution note)
- Completeness check logic (required-field rules per deal category)
- Rule flag evaluation

## Key constraint
- `countOpenIssues()` is called by `@/modules/workflow` to enforce the READY guard
- Open issues BLOCK the REVIEW → READY transition

## Boundary rules
- AI-flagged issues are written here by `@/modules/ai-assist`
- Emits audit events via `@/modules/audit`

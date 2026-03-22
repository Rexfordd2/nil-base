# Module: audit

**Task graph step:** Phase 1 / step 1.3 (createAuditEvent primitive)
**Status:** Stub — not implemented

## Owns
- AuditEvent records — immutable, append-only
- `createAuditEvent(input)` — the one cross-domain write all modules call
- Audit trail query API for the UI audit log view

## Critical invariants
- Audit events are NEVER updated or deleted through any application path
- `createAuditEvent` must NOT throw in a way that rolls back the primary operation
  (catch failures internally, log them, and continue)

## Step 1.3 deliverable
`createAuditEvent` must be callable from any module before any other domain is built.
This is why audit is bootstrapped second in the build order.

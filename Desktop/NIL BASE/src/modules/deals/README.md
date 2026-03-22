# Module: deals

**Task graph step:** Phase 1 / step 1.6
**Status:** Stub — not implemented

## Owns
- Deal record (counterparty, category, compensation, dates, deliverables)
- Source tag, deal status, revision history

## Status lifecycle
DRAFT → REVIEW → NEEDS_INFO → READY → SUBMITTED → REVISED → CLOSED
(Transitions enforced by the workflow module)

## Boundary rules
- Status transitions delegated to `@/modules/workflow`
- Risk issues live in `@/modules/review`
- Packets live in `@/modules/packet-builder`
- Emits audit events via `@/modules/audit`

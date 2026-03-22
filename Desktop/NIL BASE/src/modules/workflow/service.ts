/**
 * workflow — public service functions.
 *
 * Owns the deal status state machine: valid-transition table, guards, and
 * utility helpers. The deals domain calls isValidTransition() before updating
 * deal status so all transition logic is centralized here.
 *
 * Phase 2 guards (not yet enforced):
 *   - REVIEW → READY: blocked if Open risk issues exist
 *   - READY → SUBMITTED: blocked if no packet generated
 */
import { VALID_TRANSITIONS } from "./types";
import type { DealStatus } from "@/modules/deals";

/**
 * isValidTransition — returns true if the given from→to status change is
 * allowed by the state machine.
 */
export function isValidTransition(from: DealStatus, to: DealStatus): boolean {
  const allowed = VALID_TRANSITIONS[from];
  return allowed !== undefined && allowed.includes(to);
}

/**
 * getAllowedNextStatuses — returns the list of statuses reachable from the
 * given status.
 */
export function getAllowedNextStatuses(from: DealStatus): DealStatus[] {
  return VALID_TRANSITIONS[from] ?? [];
}

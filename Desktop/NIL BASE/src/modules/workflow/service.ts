/**
 * workflow — public service functions.
 *
 * Owns the deal status state machine: valid-transition table, guards, and
 * utility helpers. The deals domain calls isValidTransition() before updating
 * deal status so all transition logic is centralized here.
 *
 * Org-level workflow templates may override the system-default transition
 * table. Overrides must be subsets of the existing deal-status enum;
 * any status not listed in the template override falls back to the system default.
 */
import { VALID_TRANSITIONS } from "./types";
import type { DealStatus } from "@/modules/deals";
import type { OrgWorkflowTemplate } from "@/modules/orgs";

/**
 * Merges a system transition table with an org-level template override.
 * Only transitions explicitly listed in the override replace system defaults.
 * Never introduces new statuses.
 */
function mergeTransitions(
  base: Record<DealStatus, DealStatus[]>,
  template: OrgWorkflowTemplate | undefined | null,
): Record<DealStatus, DealStatus[]> {
  const overrides = template?.overrideTransitions;
  if (!overrides || Object.keys(overrides).length === 0) return base;

  const merged = { ...base };
  for (const [fromStatus, toStatuses] of Object.entries(overrides)) {
    if (fromStatus in merged && Array.isArray(toStatuses)) {
      merged[fromStatus as DealStatus] = toStatuses as DealStatus[];
    }
  }
  return merged;
}

/**
 * isValidTransition — returns true if the given from→to status change is
 * allowed by the state machine (system defaults, no org override).
 */
export function isValidTransition(from: DealStatus, to: DealStatus): boolean {
  const allowed = VALID_TRANSITIONS[from];
  return allowed !== undefined && allowed.includes(to);
}

/**
 * isValidTransitionWithConfig — respects org-level workflow template overrides.
 * Falls back to system defaults when config is absent or invalid.
 */
export function isValidTransitionWithConfig(
  from: DealStatus,
  to: DealStatus,
  template: OrgWorkflowTemplate | null | undefined,
): boolean {
  const transitions = mergeTransitions(VALID_TRANSITIONS, template);
  const allowed = transitions[from];
  return allowed !== undefined && allowed.includes(to);
}

/**
 * getAllowedNextStatuses — returns the list of statuses reachable from the
 * given status (system defaults only).
 */
export function getAllowedNextStatuses(from: DealStatus): DealStatus[] {
  return VALID_TRANSITIONS[from] ?? [];
}

/**
 * getAllowedNextStatusesWithConfig — respects org-level workflow template overrides.
 */
export function getAllowedNextStatusesWithConfig(
  from: DealStatus,
  template: OrgWorkflowTemplate | null | undefined,
): DealStatus[] {
  const transitions = mergeTransitions(VALID_TRANSITIONS, template);
  return transitions[from] ?? [];
}

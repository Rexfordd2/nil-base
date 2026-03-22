/**
 * Shared pure completeness-check logic.
 *
 * Extracted here so both the deals domain (runCompletenessCheck service) and
 * the review domain (gating functions) can compute deal completeness without
 * creating a circular module dependency.
 *
 * This is infrastructure shared across domains. It contains NO Prisma calls —
 * callers are responsible for fetching the deal data shape defined below.
 */

export type CompletenessIssueCode =
  | "MISSING_COUNTERPARTY"
  | "MISSING_CATEGORY"
  | "MISSING_COMPENSATION_VALUE"
  | "MISSING_DATE"
  | "MISSING_DELIVERABLES"
  | "MISSING_DOCUMENTS";

export interface CompletenessResult {
  isComplete: boolean;
  missingFields: CompletenessIssueCode[];
}

/** Minimal deal shape required to run completeness logic. */
export interface DealCompletenessInput {
  counterpartyName: string | null | undefined;
  category: string | null | undefined;
  compensationStructure: string | null | undefined;
  compensationValue: number | null | undefined;
  startDate: Date | null | undefined;
  endDate: Date | null | undefined;
  dueDate: Date | null | undefined;
  partyCount: number;
  deliverableCount: number;
  documentCount: number;
}

const DELIVERABLE_REQUIRED_CATEGORIES = new Set([
  "SOCIAL_MEDIA",
  "APPEARANCE",
  "LICENSING",
]);

/**
 * computeCompleteness — deterministic check against a deal's current field state.
 * Returns a structured result listing which required conditions are unmet.
 */
export function computeCompleteness(
  deal: DealCompletenessInput,
): CompletenessResult {
  const missing: CompletenessIssueCode[] = [];

  if (!deal.counterpartyName?.trim() && deal.partyCount === 0) {
    missing.push("MISSING_COUNTERPARTY");
  }

  if (!deal.category) {
    missing.push("MISSING_CATEGORY");
  }

  const requiresValue =
    deal.compensationStructure &&
    deal.compensationStructure !== "IN_KIND";
  if (requiresValue && !deal.compensationValue) {
    missing.push("MISSING_COMPENSATION_VALUE");
  }

  if (!deal.startDate && !deal.endDate && !deal.dueDate) {
    missing.push("MISSING_DATE");
  }

  if (
    deal.category &&
    DELIVERABLE_REQUIRED_CATEGORIES.has(deal.category) &&
    deal.deliverableCount === 0
  ) {
    missing.push("MISSING_DELIVERABLES");
  }

  if (deal.documentCount === 0) {
    missing.push("MISSING_DOCUMENTS");
  }

  return {
    isComplete: missing.length === 0,
    missingFields: missing,
  };
}

/** Human-readable label for each completeness issue code. */
export const COMPLETENESS_ISSUE_LABELS: Record<CompletenessIssueCode, string> = {
  MISSING_COUNTERPARTY: "Counterparty name or party not set",
  MISSING_CATEGORY: "Deal category not set",
  MISSING_COMPENSATION_VALUE: "Compensation value required for this structure",
  MISSING_DATE: "At least one date (start, end, or due) is required",
  MISSING_DELIVERABLES: "Deliverables required for this deal type",
  MISSING_DOCUMENTS: "No supporting documents attached",
};

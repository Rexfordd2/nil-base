import type { DealStatus } from "@/modules/deals";

export interface TransitionInput {
  dealId: string;
  orgId: string;
  fromStatus: DealStatus;
  toStatus: DealStatus;
  actorUserId: string;
}

export interface TransitionResult {
  success: boolean;
  newStatus: DealStatus;
}

/** Valid transitions in the deal state machine. */
export const VALID_TRANSITIONS: Record<DealStatus, DealStatus[]> = {
  DRAFT: ["REVIEW"],
  REVIEW: ["NEEDS_INFO", "READY"],
  NEEDS_INFO: ["REVIEW"],
  READY: ["SUBMITTED"],
  SUBMITTED: ["REVISED", "CLOSED"],
  REVISED: ["REVIEW"],
  CLOSED: [],
};

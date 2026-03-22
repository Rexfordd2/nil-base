/** Portal-specific view types for the athlete-facing portal. */
export interface AthletePortalContext {
  athleteId: string;
  userId: string;
  orgId: string;
}

export interface PortalTaskSummary {
  id: string;
  title: string;
  description: string | null;
  status: "PENDING" | "COMPLETE";
  dueDate: Date | null;
  linkedDealId: string | null;
}

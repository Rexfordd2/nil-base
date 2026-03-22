export type TimelineEventType =
  | "RECRUITING_CONTACT"
  | "SCHOOL_ENROLLMENT"
  | "TRANSFER_INITIATED"
  | "TRANSFER_COMPLETED"
  | "DEAL_OPENED"
  | "DEAL_SUBMITTED"
  | "DEAL_REVISED"
  | "DEAL_CLOSED"
  | "COMMUNICATION_LOGGED"
  | "NOTE"
  | "EVIDENCE_SUBMITTED"
  | "ACTION_APPROVED"
  | "SUBMISSION_REJECTED"
  | "EXPORT_GENERATED";

export interface CreateTimelineEventInput {
  orgId: string;
  athleteId: string;
  dealId?: string;
  actorUserId?: string;
  eventType: TimelineEventType;
  note?: string;
  occurredAt?: Date;
}

export interface TimelineEventRecord {
  id: string;
  orgId: string;
  athleteId: string;
  dealId: string | null;
  actorUserId: string | null;
  eventType: TimelineEventType;
  note: string | null;
  occurredAt: Date;
  createdAt: Date;
}

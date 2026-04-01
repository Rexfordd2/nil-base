/**
 * Notification type constants and named input/output shapes.
 * Using string constants (not a Prisma enum) so new notification types can be
 * added without a schema migration.
 */

// ─── Notification type constants ─────────────────────────────────────────────

export const NOTIFICATION_TYPES = {
  DEAL_STATUS_CHANGED: "deal.status.changed",
  REVIEWER_ASSIGNED: "review.assigned",
  RISK_ISSUE_CREATED: "risk.issue.created",
  RISK_ISSUE_RESOLVED: "risk.issue.resolved",
  PACKET_GENERATED: "packet.generated",
  EXPORT_GENERATED: "export.generated",
  EXPORT_FAILED: "export.failed",
  ATHLETE_TASK_CREATED: "athlete.task.created",
  ATHLETE_EVIDENCE_SUBMITTED: "athlete.evidence.submitted",
  ATHLETE_ACTION_APPROVED: "athlete.action.approved",
  ATHLETE_ACTION_REJECTED: "athlete.action.rejected",
} as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];

// ─── Service input/output shapes ─────────────────────────────────────────────

export interface EmitWorkflowNotificationInput {
  orgId: string;
  recipientUserId: string;
  type: NotificationType;
  message: string;
  linkedEntityType?: string;
  linkedEntityId?: string;
  /** Caller-supplied idempotency key — prevents duplicate notifications for the same logical event. */
  dedupeKey?: string;
}

export interface NotificationRecord {
  id: string;
  orgId: string;
  recipientUserId: string;
  type: string;
  message: string;
  read: boolean;
  linkedEntityType: string | null;
  linkedEntityId: string | null;
  createdAt: Date;
}

export interface ListNotificationsInput {
  orgId: string;
  recipientUserId: string;
  unreadOnly?: boolean | undefined;
  limit?: number | undefined;
}

/**
 * notifications — public service functions.
 *
 * Design rules:
 * - Never throws — failures are logged and swallowed so notification writes
 *   never roll back or block the primary workflow operation.
 * - Idempotent: if a dedupeKey is supplied and a notification with that key
 *   already exists for the org, the create is skipped.
 * - No email dispatch — that requires an ADR-approved vendor. This module
 *   persists in-app notifications only. Email remains in the worker stub.
 * - Audit events are emitted for notification.emitted and notification.read.
 */
import { logger } from "@/lib/observability";
import { createAuditEvent } from "@/modules/audit";
import {
  insertNotification,
  findNotificationsByRecipient,
  markNotificationReadById,
  countUnreadForRecipient,
  findNotificationByDedupeKey,
} from "./queries";
import { emitNotificationSchema, listNotificationsSchema, markReadSchema } from "./validators";
import type {
  EmitWorkflowNotificationInput,
  ListNotificationsInput,
  NotificationRecord,
} from "./types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toRecord(row: {
  id: string;
  organizationId: string;
  recipientUserId: string;
  type: string;
  message: string;
  read: boolean;
  linkedEntityType: string | null;
  linkedEntityId: string | null;
  createdAt: Date;
}): NotificationRecord {
  return {
    id: row.id,
    orgId: row.organizationId,
    recipientUserId: row.recipientUserId,
    type: row.type,
    message: row.message,
    read: row.read,
    linkedEntityType: row.linkedEntityType,
    linkedEntityId: row.linkedEntityId,
    createdAt: row.createdAt,
  };
}

// ─── emitWorkflowNotification ─────────────────────────────────────────────────

/**
 * Creates a persisted in-app notification for a specific recipient.
 * If a dedupeKey is supplied and already exists for this org, the call is
 * silently skipped (idempotent).
 *
 * Never throws. All errors are logged and swallowed.
 * Emits: notification.emitted (audit)
 */
export async function emitWorkflowNotification(
  input: EmitWorkflowNotificationInput,
): Promise<void> {
  const parsed = emitNotificationSchema.safeParse({
    recipientUserId: input.recipientUserId,
    type: input.type,
    message: input.message,
    linkedEntityType: input.linkedEntityType,
    linkedEntityId: input.linkedEntityId,
    dedupeKey: input.dedupeKey,
  });

  if (!parsed.success) {
    logger.warn("notifications.emitWorkflowNotification: invalid input", {
      orgId: input.orgId,
      type: input.type,
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    // Idempotency: skip if dedupeKey already exists in this org.
    if (parsed.data.dedupeKey) {
      const existing = await findNotificationByDedupeKey(
        parsed.data.dedupeKey,
        input.orgId,
      );
      if (existing) return;
    }

    const row = await insertNotification({
      organizationId: input.orgId,
      recipientUserId: parsed.data.recipientUserId,
      type: parsed.data.type,
      message: parsed.data.message,
      linkedEntityType: parsed.data.linkedEntityType ?? null,
      linkedEntityId: parsed.data.linkedEntityId ?? null,
      dedupeKey: parsed.data.dedupeKey ?? null,
    });

    await createAuditEvent({
      orgId: input.orgId,
      entityType: "Notification",
      entityId: row.id,
      action: "notification.emitted",
      after: {
        recipientUserId: parsed.data.recipientUserId,
        type: parsed.data.type,
        linkedEntityType: parsed.data.linkedEntityType ?? null,
        linkedEntityId: parsed.data.linkedEntityId ?? null,
      },
    });
  } catch (err) {
    logger.error("notifications.emitWorkflowNotification: write failed", {
      err: err instanceof Error ? err.message : String(err),
      orgId: input.orgId,
      type: input.type,
      recipientUserId: input.recipientUserId,
    });
  }
}

// ─── listNotificationsForUser ─────────────────────────────────────────────────

/**
 * Returns persisted notifications for the given recipient.
 * Callers are responsible for verifying that recipientUserId matches the
 * authenticated user before calling this function.
 */
export async function listNotificationsForUser(
  input: ListNotificationsInput,
): Promise<NotificationRecord[]> {
  const parsed = listNotificationsSchema.safeParse({
    recipientUserId: input.recipientUserId,
    unreadOnly: input.unreadOnly,
    limit: input.limit,
  });

  if (!parsed.success) {
    logger.warn("notifications.listNotificationsForUser: invalid input", {
      orgId: input.orgId,
    });
    return [];
  }

  const rows = await findNotificationsByRecipient(
    parsed.data.recipientUserId,
    input.orgId,
    {
      ...(parsed.data.unreadOnly !== undefined ? { unreadOnly: parsed.data.unreadOnly } : {}),
      ...(parsed.data.limit !== undefined ? { limit: parsed.data.limit } : {}),
    },
  );

  return rows.map(toRecord);
}

// ─── markNotificationRead ─────────────────────────────────────────────────────

/**
 * Marks a notification as read. Only marks records that belong to this org.
 * Emits: notification.read (audit)
 *
 * Never throws.
 */
export async function markNotificationRead(
  orgId: string,
  notificationId: string,
  actorUserId: string,
): Promise<void> {
  const parsed = markReadSchema.safeParse({ notificationId });
  if (!parsed.success) {
    logger.warn("notifications.markNotificationRead: invalid notificationId", {
      orgId,
      notificationId,
    });
    return;
  }

  try {
    await markNotificationReadById(parsed.data.notificationId, orgId);

    await createAuditEvent({
      orgId,
      actorUserId,
      entityType: "Notification",
      entityId: parsed.data.notificationId,
      action: "notification.read",
    });
  } catch (err) {
    logger.error("notifications.markNotificationRead: failed", {
      err: err instanceof Error ? err.message : String(err),
      orgId,
      notificationId,
    });
  }
}

// ─── countUnreadNotifications ─────────────────────────────────────────────────

export async function countUnreadNotifications(
  orgId: string,
  recipientUserId: string,
): Promise<number> {
  try {
    return await countUnreadForRecipient(recipientUserId, orgId);
  } catch (err) {
    logger.error("notifications.countUnreadNotifications: failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return 0;
  }
}

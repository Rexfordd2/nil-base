/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include organizationId in the WHERE clause.
 */
import { db } from "@/lib/database";

const SELECT_NOTIFICATION = {
  id: true,
  organizationId: true,
  recipientUserId: true,
  type: true,
  message: true,
  read: true,
  linkedEntityType: true,
  linkedEntityId: true,
  createdAt: true,
} as const;

export async function insertNotification(data: {
  organizationId: string;
  recipientUserId: string;
  type: string;
  message: string;
  linkedEntityType?: string | null;
  linkedEntityId?: string | null;
  dedupeKey?: string | null;
}) {
  return db.notification.create({
    data: {
      organizationId: data.organizationId,
      recipientUserId: data.recipientUserId,
      type: data.type,
      message: data.message,
      linkedEntityType: data.linkedEntityType ?? null,
      linkedEntityId: data.linkedEntityId ?? null,
      dedupeKey: data.dedupeKey ?? null,
    },
    select: SELECT_NOTIFICATION,
  });
}

export async function findNotificationsByRecipient(
  recipientUserId: string,
  organizationId: string,
  opts: { unreadOnly?: boolean; limit?: number } = {},
) {
  return db.notification.findMany({
    where: {
      recipientUserId,
      organizationId,
      ...(opts.unreadOnly ? { read: false } : {}),
    },
    select: SELECT_NOTIFICATION,
    orderBy: { createdAt: "desc" },
    take: opts.limit ?? 50,
  });
}

export async function markNotificationReadById(
  notificationId: string,
  organizationId: string,
) {
  return db.notification.updateMany({
    where: { id: notificationId, organizationId },
    data: { read: true },
  });
}

export async function countUnreadForRecipient(
  recipientUserId: string,
  organizationId: string,
): Promise<number> {
  return db.notification.count({
    where: { recipientUserId, organizationId, read: false },
  });
}

export async function findNotificationByDedupeKey(
  dedupeKey: string,
  organizationId: string,
) {
  return db.notification.findFirst({
    where: { dedupeKey, organizationId },
    select: { id: true },
  });
}

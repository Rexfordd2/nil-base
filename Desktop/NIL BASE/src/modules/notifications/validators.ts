/**
 * PRIVATE — do not import from outside this module.
 */
import { z } from "zod";

export const emitNotificationSchema = z.object({
  recipientUserId: z.string().uuid(),
  type: z.string().min(1),
  message: z.string().min(1).max(500),
  linkedEntityType: z.string().optional(),
  linkedEntityId: z.string().uuid().optional(),
  dedupeKey: z.string().max(255).optional(),
});

export const markReadSchema = z.object({
  notificationId: z.string().uuid(),
});

export const listNotificationsSchema = z.object({
  recipientUserId: z.string().uuid(),
  unreadOnly: z.boolean().optional(),
  limit: z.number().int().min(1).max(200).optional(),
});

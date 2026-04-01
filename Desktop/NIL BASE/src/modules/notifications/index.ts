/**
 * notifications — public module entrypoint.
 * Other modules import ONLY from this file.
 */
export {
  emitWorkflowNotification,
  listNotificationsForUser,
  markNotificationRead,
  countUnreadNotifications,
} from "./service";
export type {
  NotificationRecord,
  NotificationType,
  EmitWorkflowNotificationInput,
  ListNotificationsInput,
} from "./types";
export { NOTIFICATION_TYPES } from "./types";

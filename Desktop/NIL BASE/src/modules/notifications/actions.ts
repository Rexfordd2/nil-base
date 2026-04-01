"use server";

/**
 * notifications — server actions.
 *
 * Exposes notification reads and mark-read to server components and client forms.
 * All writes flow through service functions; no direct Prisma access here.
 */
import { requireOrgAccess } from "@/lib/auth";
import { requireOrgMembership } from "@/lib/auth/require-org-membership";
import { listNotificationsForUser, markNotificationRead, countUnreadNotifications } from "./service";

// ─── listNotificationsAction ──────────────────────────────────────────────────

export async function listNotificationsAction(
  orgId: string,
  opts: { unreadOnly?: boolean; limit?: number } = {},
): Promise<{
  data?: { notifications: Awaited<ReturnType<typeof listNotificationsForUser>>; unreadCount: number };
  error?: string;
}> {
  try {
    const ctx = await requireOrgMembership(orgId);
    const [notifications, unreadCount] = await Promise.all([
      listNotificationsForUser({
        orgId,
        recipientUserId: ctx.user.userId,
        ...(opts.unreadOnly !== undefined ? { unreadOnly: opts.unreadOnly } : {}),
        ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
      }),
      countUnreadNotifications(orgId, ctx.user.userId),
    ]);
    return { data: { notifications, unreadCount } };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to load notifications." };
  }
}

// ─── markNotificationReadAction ───────────────────────────────────────────────

export async function markNotificationReadAction(
  orgId: string,
  notificationId: string,
): Promise<{ error?: string }> {
  try {
    const ctx = await requireOrgMembership(orgId);
    await markNotificationRead(orgId, notificationId, ctx.user.userId);
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to mark notification read." };
  }
}

// ─── Operator-gated export ────────────────────────────────────────────────────

export async function listOrgNotificationsAction(
  orgId: string,
  recipientUserId: string,
  opts: { unreadOnly?: boolean; limit?: number } = {},
): Promise<{
  data?: Awaited<ReturnType<typeof listNotificationsForUser>>;
  error?: string;
}> {
  try {
    await requireOrgAccess(orgId, "deal:read");
    const notifications = await listNotificationsForUser({
      orgId,
      recipientUserId,
      ...(opts.unreadOnly !== undefined ? { unreadOnly: opts.unreadOnly } : {}),
      ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
    });
    return { data: notifications };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to load notifications." };
  }
}

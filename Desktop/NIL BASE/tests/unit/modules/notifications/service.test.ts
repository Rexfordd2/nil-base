/**
 * Unit tests: notifications service.
 *
 * Verifies:
 * - Notification emission creates a record and emits an audit event.
 * - Idempotency: duplicate dedupeKey is silently skipped.
 * - listNotificationsForUser returns org-scoped results.
 * - countUnreadNotifications returns correct count.
 * - markNotificationRead marks the record and emits an audit event.
 * - Service never throws — errors are swallowed and logged.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mock queries layer ────────────────────────────────────────────────────────
vi.mock("@/modules/notifications/queries", () => ({
  insertNotification: vi.fn(),
  findNotificationsByRecipient: vi.fn(),
  markNotificationReadById: vi.fn(),
  countUnreadForRecipient: vi.fn(),
  findNotificationByDedupeKey: vi.fn(),
}));

// ── Mock audit ────────────────────────────────────────────────────────────────
vi.mock("@/modules/audit", () => ({
  createAuditEvent: vi.fn(),
}));

// ── Mock logger ───────────────────────────────────────────────────────────────
vi.mock("@/lib/observability", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import {
  emitWorkflowNotification,
  listNotificationsForUser,
  markNotificationRead,
  countUnreadNotifications,
} from "@/modules/notifications/service";
import {
  insertNotification,
  findNotificationsByRecipient,
  markNotificationReadById,
  countUnreadForRecipient,
  findNotificationByDedupeKey,
} from "@/modules/notifications/queries";
import { createAuditEvent } from "@/modules/audit";
import { logger } from "@/lib/observability";

const mockInsert = vi.mocked(insertNotification);
const mockFind = vi.mocked(findNotificationsByRecipient);
const mockMarkRead = vi.mocked(markNotificationReadById);
const mockCount = vi.mocked(countUnreadForRecipient);
const mockFindDedupe = vi.mocked(findNotificationByDedupeKey);
const mockAudit = vi.mocked(createAuditEvent);
const mockLogger = vi.mocked(logger);

const ORG_ID = "00000000-0000-0000-0000-000000000001";
const USER_ID = "00000000-0000-0000-0000-000000000002";
const NOTIF_ID = "00000000-0000-0000-0000-000000000003";

const FAKE_NOTIFICATION = {
  id: NOTIF_ID,
  organizationId: ORG_ID,
  recipientUserId: USER_ID,
  type: "deal.status.changed",
  message: "Deal status changed to REVIEW",
  read: false,
  linkedEntityType: "Deal",
  linkedEntityId: null,
  createdAt: new Date("2025-01-01T00:00:00Z"),
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ─────────────────────────────────────────────────────────────────────────────
describe("emitWorkflowNotification", () => {
  it("creates a notification record and emits an audit event", async () => {
    mockFindDedupe.mockResolvedValue(null);
    mockInsert.mockResolvedValue(FAKE_NOTIFICATION);

    await emitWorkflowNotification({
      orgId: ORG_ID,
      recipientUserId: USER_ID,
      type: "deal.status.changed",
      message: "Deal status changed to REVIEW",
    });

    expect(mockInsert).toHaveBeenCalledOnce();
    expect(mockAudit).toHaveBeenCalledOnce();
  });

  it("skips creation when dedupeKey already exists", async () => {
    mockFindDedupe.mockResolvedValue({ id: NOTIF_ID });

    await emitWorkflowNotification({
      orgId: ORG_ID,
      recipientUserId: USER_ID,
      type: "deal.status.changed",
      message: "Deal status changed",
      dedupeKey: "deal.status.changed:deal-123:REVIEW",
    });

    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it("does not throw when the insert fails", async () => {
    mockFindDedupe.mockResolvedValue(null);
    mockInsert.mockRejectedValue(new Error("DB error"));

    await expect(
      emitWorkflowNotification({
        orgId: ORG_ID,
        recipientUserId: USER_ID,
        type: "deal.status.changed",
        message: "Deal status changed",
      }),
    ).resolves.toBeUndefined();

    expect(mockLogger.error).toHaveBeenCalled();
  });

  it("does not query dedupeKey if none is provided", async () => {
    mockFindDedupe.mockResolvedValue(null);
    mockInsert.mockResolvedValue(FAKE_NOTIFICATION);

    await emitWorkflowNotification({
      orgId: ORG_ID,
      recipientUserId: USER_ID,
      type: "deal.status.changed",
      message: "Deal status changed",
    });

    expect(mockFindDedupe).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("listNotificationsForUser", () => {
  it("returns notifications mapped to NotificationRecord shape", async () => {
    mockFind.mockResolvedValue([FAKE_NOTIFICATION]);

    const result = await listNotificationsForUser({
      orgId: ORG_ID,
      recipientUserId: USER_ID,
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: NOTIF_ID,
      orgId: ORG_ID,
      recipientUserId: USER_ID,
      type: "deal.status.changed",
      read: false,
    });
  });

  it("passes unreadOnly and limit through to the query", async () => {
    mockFind.mockResolvedValue([]);

    await listNotificationsForUser({
      orgId: ORG_ID,
      recipientUserId: USER_ID,
      unreadOnly: true,
      limit: 10,
    });

    expect(mockFind).toHaveBeenCalledWith(USER_ID, ORG_ID, {
      unreadOnly: true,
      limit: 10,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("countUnreadNotifications", () => {
  it("returns the unread count", async () => {
    mockCount.mockResolvedValue(5);

    const count = await countUnreadNotifications(ORG_ID, USER_ID);

    expect(count).toBe(5);
  });

  it("returns 0 on DB error without throwing", async () => {
    mockCount.mockRejectedValue(new Error("DB error"));

    await expect(countUnreadNotifications(ORG_ID, USER_ID)).resolves.toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("markNotificationRead", () => {
  it("marks the notification and emits an audit event", async () => {
    mockMarkRead.mockResolvedValue({ count: 1 });

    await markNotificationRead(ORG_ID, NOTIF_ID, USER_ID);

    expect(mockMarkRead).toHaveBeenCalledWith(NOTIF_ID, ORG_ID);
    expect(mockAudit).toHaveBeenCalledOnce();
  });

  it("does not throw when the update fails", async () => {
    mockMarkRead.mockRejectedValue(new Error("DB error") as never);

    await expect(
      markNotificationRead(ORG_ID, NOTIF_ID, USER_ID),
    ).resolves.toBeUndefined();

    expect(mockLogger.error).toHaveBeenCalled();
  });
});

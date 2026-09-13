import { describe, it, expect, vi, beforeEach } from "vitest";
import { CLERK_RECEIPT_STATUSES } from "@/modules/clerk-webhooks/constants";

const {
  mockReceiptCreate,
  mockReceiptFindUnique,
  mockReceiptUpdateMany,
  mockReceiptUpdate,
  mockReceiptFindMany,
  mockSyncMembership,
  mockRemoveMembership,
  mockUpsertUser,
  mockDeprovision,
  mockSyncOrg,
} = vi.hoisted(() => ({
  mockReceiptCreate: vi.fn(),
  mockReceiptFindUnique: vi.fn(),
  mockReceiptUpdateMany: vi.fn(),
  mockReceiptUpdate: vi.fn(),
  mockReceiptFindMany: vi.fn(),
  mockSyncMembership: vi.fn(),
  mockRemoveMembership: vi.fn(),
  mockUpsertUser: vi.fn(),
  mockDeprovision: vi.fn(),
  mockSyncOrg: vi.fn(),
}));

vi.mock("@/lib/database", () => ({
  db: {
    clerkWebhookReceipt: {
      create: mockReceiptCreate,
      findUnique: mockReceiptFindUnique,
      updateMany: mockReceiptUpdateMany,
      update: mockReceiptUpdate,
      findMany: mockReceiptFindMany,
    },
    membershipRevocation: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  },
}));

vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock("@/modules/users-and-membership", () => ({
  upsertUserFromClerk: mockUpsertUser,
  syncMembershipFromClerkWebhook: mockSyncMembership,
  removeMembershipFromClerkWebhook: mockRemoveMembership,
  deprovisionUserFromClerkWebhook: mockDeprovision,
  listMembershipsWithClerkUserForOrg: vi.fn(),
  resolveOrgByClerkOrgId: vi.fn().mockResolvedValue({ id: "org-local", clerkOrgId: "org_clerk" }),
}));

vi.mock("@/modules/orgs", () => ({
  syncOrgFromClerkWebhook: mockSyncOrg,
}));

import { acceptVerifiedClerkWebhook } from "@/modules/clerk-webhooks/receipts";

const SVIX_ID = "msg_foundation_1";
const NOW_SECONDS = "1757700000";

function membershipEvent(role = "org:member") {
  return {
    type: "organizationMembership.created",
    data: {
      role,
      organization: { id: "org_clerk" },
      public_user_data: { user_id: "user_clerk" },
    },
  };
}

describe("acceptVerifiedClerkWebhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReceiptUpdate.mockResolvedValue({});
    mockReceiptFindMany.mockResolvedValue([]);
  });

  it("returns persist_failed without acknowledging when the receipt cannot be stored", async () => {
    mockReceiptCreate.mockRejectedValueOnce(new Error("connection refused"));
    const result = await acceptVerifiedClerkWebhook({
      svixId: SVIX_ID,
      svixTimestamp: NOW_SECONDS,
      event: membershipEvent(),
    });
    expect(result).toEqual({
      ok: false,
      httpStatus: 500,
      outcome: "persist_failed",
    });
    expect(mockSyncMembership).not.toHaveBeenCalled();
  });

  it("returns duplicate 200 when the svix id is already processed", async () => {
    mockReceiptCreate.mockRejectedValueOnce({ code: "P2002" });
    mockReceiptFindUnique.mockResolvedValueOnce({
      id: "receipt-1",
      status: CLERK_RECEIPT_STATUSES.PROCESSED,
    });
    const result = await acceptVerifiedClerkWebhook({
      svixId: SVIX_ID,
      svixTimestamp: NOW_SECONDS,
      event: membershipEvent(),
    });
    expect(result.outcome).toBe("duplicate");
    expect(result.httpStatus).toBe(200);
    expect(mockSyncMembership).not.toHaveBeenCalled();
  });

  it("retries when membership synchronization returns null", async () => {
    mockReceiptCreate.mockResolvedValueOnce({
      id: "receipt-1",
      status: CLERK_RECEIPT_STATUSES.RECEIVED,
    });
    mockReceiptUpdateMany.mockResolvedValueOnce({ count: 1 });
    mockReceiptFindUnique.mockResolvedValueOnce({
      id: "receipt-1",
      eventType: "organizationMembership.created",
      payload: membershipEvent(),
      svixTimestamp: new Date(),
      attempts: 1,
      maxAttempts: 8,
    });
    mockSyncMembership.mockResolvedValueOnce(null);

    const result = await acceptVerifiedClerkWebhook({
      svixId: SVIX_ID,
      svixTimestamp: NOW_SECONDS,
      event: membershipEvent(),
    });
    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBe(500);
    expect(result.outcome).toBe("retry");
  });

  it("processes a membership role change", async () => {
    mockReceiptCreate.mockResolvedValueOnce({
      id: "receipt-1",
      status: CLERK_RECEIPT_STATUSES.RECEIVED,
    });
    mockReceiptUpdateMany.mockResolvedValueOnce({ count: 1 });
    mockReceiptFindUnique.mockResolvedValueOnce({
      id: "receipt-1",
      eventType: "organizationMembership.updated",
      payload: membershipEvent("ADVISOR"),
      svixTimestamp: new Date(),
      attempts: 1,
      maxAttempts: 8,
    });
    mockSyncMembership.mockResolvedValueOnce({
      id: "mem-1",
      orgId: "org",
      userId: "user",
      role: "ADVISOR",
      createdAt: new Date(),
    });

    const result = await acceptVerifiedClerkWebhook({
      svixId: "msg_role_change",
      svixTimestamp: NOW_SECONDS,
      event: {
        type: "organizationMembership.updated",
        data: membershipEvent("ADVISOR").data,
      },
    });
    expect(result.ok).toBe(true);
    expect(mockSyncMembership).toHaveBeenCalledWith({
      clerkOrgId: "org_clerk",
      clerkUserId: "user_clerk",
      role: "ADVISOR",
    });
  });
});

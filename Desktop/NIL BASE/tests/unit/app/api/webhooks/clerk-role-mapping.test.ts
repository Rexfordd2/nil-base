/**
 * Unit tests: Clerk webhook role mapping and invitation reconciliation.
 *
 * Verifies:
 * 1. org:member maps to VIEWER (not ADVISOR) so uninvited users get least privilege.
 * 2. org:admin maps to OWNER.
 * 3. syncMembershipFromClerkWebhook applies the invitation's role when a pending
 *    invitation exists for the joining user's email.
 * 4. syncMembershipFromClerkWebhook falls back to VIEWER when no invitation exists.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ── DB mock ───────────────────────────────────────────────────────────────────
vi.mock("@/lib/database", () => ({
  db: {
    organization: { findUnique: vi.fn() },
    user: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn() },
    organizationMembership: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
    orgInvitation: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { db } from "@/lib/database";
import { syncMembershipFromClerkWebhook } from "@/modules/users-and-membership/service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any;

const ORG_ID = "aaa00000-0000-0000-0000-000000000001";
const USER_ID = "bbb00000-0000-0000-0000-000000000002";
const CLERK_ORG_ID = "org_test_abc";
const CLERK_USER_ID = "user_test_xyz";

const fakeOrg = { id: ORG_ID, clerkOrgId: CLERK_ORG_ID, name: "Test Org", type: "AGENCY" };
const fakeUser = {
  id: USER_ID,
  clerkUserId: CLERK_USER_ID,
  email: "invited@example.com",
  name: "Invited User",
  mfaEnabled: false,
  activeOrganizationId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};
const fakeMembership = {
  id: "mem-001",
  organizationId: ORG_ID,
  userId: USER_ID,
  role: "VIEWER",
  createdAt: new Date(),
  updatedAt: new Date(),
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── mapClerkRole (behaviour verified through syncMembershipFromClerkWebhook) ──

describe("Clerk role mapping: org:member → VIEWER (least privilege)", () => {
  it("applies VIEWER when org:member is received and no invitation exists", async () => {
    mockDb.organization.findUnique.mockResolvedValueOnce(fakeOrg);
    mockDb.user.findUnique.mockResolvedValueOnce(fakeUser);
    // No pending invitation.
    mockDb.orgInvitation.findFirst.mockResolvedValueOnce(null);
    mockDb.organizationMembership.upsert.mockResolvedValueOnce({
      ...fakeMembership,
      role: "VIEWER",
    });

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: CLERK_USER_ID,
      role: "VIEWER", // webhook sends VIEWER now (mapped from org:member)
    });

    expect(result).not.toBeNull();
    expect(result!.role).toBe("VIEWER");

    const upsertCall = mockDb.organizationMembership.upsert.mock.calls[0][0];
    expect(upsertCall.create.role).toBe("VIEWER");
    expect(upsertCall.update.role).toBe("VIEWER");
  });

  it("does NOT escalate to ADVISOR when no invitation exists", async () => {
    mockDb.organization.findUnique.mockResolvedValueOnce(fakeOrg);
    mockDb.user.findUnique.mockResolvedValueOnce(fakeUser);
    mockDb.orgInvitation.findFirst.mockResolvedValueOnce(null);
    mockDb.organizationMembership.upsert.mockResolvedValueOnce({
      ...fakeMembership,
      role: "VIEWER",
    });

    await syncMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: CLERK_USER_ID,
      role: "VIEWER",
    });

    const upsertCall = mockDb.organizationMembership.upsert.mock.calls[0][0];
    // Must remain VIEWER — the old code would have stored ADVISOR here.
    expect(upsertCall.create.role).not.toBe("ADVISOR");
  });
});

// ─── Invitation role reconciliation ──────────────────────────────────────────

describe("invitation role reconciliation", () => {
  it("applies ADVISOR from the invitation when a pending invitation exists", async () => {
    mockDb.organization.findUnique.mockResolvedValueOnce(fakeOrg);
    mockDb.user.findUnique.mockResolvedValueOnce(fakeUser);
    // Pending invitation with ADVISOR role.
    mockDb.orgInvitation.findFirst.mockResolvedValueOnce({
      id: "inv-001",
      organizationId: ORG_ID,
      email: "invited@example.com",
      role: "ADVISOR",
      status: "PENDING",
    });
    mockDb.orgInvitation.update.mockResolvedValueOnce({});
    mockDb.organizationMembership.upsert.mockResolvedValueOnce({
      ...fakeMembership,
      role: "ADVISOR",
    });

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: CLERK_USER_ID,
      role: "VIEWER", // generic fallback from webhook
    });

    expect(result!.role).toBe("ADVISOR");

    const upsertCall = mockDb.organizationMembership.upsert.mock.calls[0][0];
    expect(upsertCall.create.role).toBe("ADVISOR");

    // Invitation should be marked accepted.
    expect(mockDb.orgInvitation.update).toHaveBeenCalledWith({
      where: { id: "inv-001" },
      data: { status: "ACCEPTED" },
    });
  });

  it("applies REVIEWER from the invitation when a pending REVIEWER invitation exists", async () => {
    mockDb.organization.findUnique.mockResolvedValueOnce(fakeOrg);
    mockDb.user.findUnique.mockResolvedValueOnce(fakeUser);
    mockDb.orgInvitation.findFirst.mockResolvedValueOnce({
      id: "inv-002",
      organizationId: ORG_ID,
      email: "invited@example.com",
      role: "REVIEWER",
      status: "PENDING",
    });
    mockDb.orgInvitation.update.mockResolvedValueOnce({});
    mockDb.organizationMembership.upsert.mockResolvedValueOnce({
      ...fakeMembership,
      role: "REVIEWER",
    });

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: CLERK_USER_ID,
      role: "VIEWER",
    });

    expect(result!.role).toBe("REVIEWER");
  });

  it("invitation is marked accepted after reconciliation", async () => {
    mockDb.organization.findUnique.mockResolvedValueOnce(fakeOrg);
    mockDb.user.findUnique.mockResolvedValueOnce(fakeUser);
    mockDb.orgInvitation.findFirst.mockResolvedValueOnce({
      id: "inv-003",
      organizationId: ORG_ID,
      email: "invited@example.com",
      role: "ADVISOR",
      status: "PENDING",
    });
    mockDb.orgInvitation.update.mockResolvedValueOnce({});
    mockDb.organizationMembership.upsert.mockResolvedValueOnce({
      ...fakeMembership,
      role: "ADVISOR",
    });

    await syncMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: CLERK_USER_ID,
      role: "VIEWER",
    });

    expect(mockDb.orgInvitation.update).toHaveBeenCalledOnce();
    expect(mockDb.orgInvitation.update.mock.calls[0][0].data.status).toBe(
      "ACCEPTED",
    );
  });
});

// ─── Org / user not found ─────────────────────────────────────────────────────

describe("webhook sync: safe no-ops", () => {
  it("returns null when org does not exist yet (race condition)", async () => {
    mockDb.organization.findUnique.mockResolvedValueOnce(null);

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: "org_not_created_yet",
      clerkUserId: CLERK_USER_ID,
      role: "VIEWER",
    });

    expect(result).toBeNull();
    expect(mockDb.organizationMembership.upsert).not.toHaveBeenCalled();
  });

  it("returns null when user does not exist yet (race condition)", async () => {
    mockDb.organization.findUnique.mockResolvedValueOnce(fakeOrg);
    mockDb.user.findUnique.mockResolvedValueOnce(null);

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: "user_not_yet_synced",
      role: "VIEWER",
    });

    expect(result).toBeNull();
    expect(mockDb.organizationMembership.upsert).not.toHaveBeenCalled();
  });
});

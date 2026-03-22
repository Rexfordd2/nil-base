import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/modules/users-and-membership/queries", () => ({
  findUserByClerkId: vi.fn(),
  findUserById: vi.fn(),
  upsertUser: vi.fn(),
  setUserActiveOrg: vi.fn(),
  findMembershipByOrgAndUser: vi.fn(),
  findMembershipsByUserId: vi.fn(),
  findMembershipsByOrgId: vi.fn(),
  upsertMembership: vi.fn(),
  deleteMembership: vi.fn(),
  findOrgByClerkId: vi.fn(),
  findOrgByClerkOrgId: vi.fn(),
  findPendingInvitationByClerkId: vi.fn(),
  findPendingInvitationByOrgAndEmail: vi.fn(),
  markInvitationAccepted: vi.fn(),
}));

import {
  upsertUserFromClerk,
  resolveUserByClerkId,
  listMembershipsForUser,
  updateActiveOrganization,
  syncMembershipFromClerkWebhook,
  removeMembershipFromClerkWebhook,
  getMembershipForOrg,
} from "@/modules/users-and-membership/service";
import * as queries from "@/modules/users-and-membership/queries";

const mockUpsertUser = vi.mocked(queries.upsertUser);
const mockFindByClerkId = vi.mocked(queries.findUserByClerkId);
const mockFindMembershipsForUser = vi.mocked(queries.findMembershipsByUserId);
const mockSetUserActiveOrg = vi.mocked(queries.setUserActiveOrg);
const mockFindMembershipByOrgUser = vi.mocked(queries.findMembershipByOrgAndUser);
const mockUpsertMembership = vi.mocked(queries.upsertMembership);
const mockDeleteMembership = vi.mocked(queries.deleteMembership);
const mockFindOrgByClerkOrgId = vi.mocked(queries.findOrgByClerkOrgId);
const mockFindPendingInvitationByOrgAndEmail = vi.mocked(
  queries.findPendingInvitationByOrgAndEmail,
);

const ORG_ID = "550e8400-e29b-41d4-a716-446655440000";
const USER_ID = "550e8400-e29b-41d4-a716-446655440001";
const CLERK_USER_ID = "user_clerk_abc";
const CLERK_ORG_ID = "org_clerk_xyz";

const fakeUserRow = {
  id: USER_ID,
  clerkUserId: CLERK_USER_ID,
  email: "test@example.com",
  name: "Test User",
  mfaEnabled: false,
  activeOrganizationId: null as string | null,
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-01"),
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── upsertUserFromClerk ──────────────────────────────────────────────────────

describe("upsertUserFromClerk", () => {
  it("upserts user and returns UserRecord", async () => {
    mockUpsertUser.mockResolvedValueOnce(fakeUserRow as never);

    const result = await upsertUserFromClerk({
      clerkUserId: CLERK_USER_ID,
      email: "test@example.com",
      name: "Test User",
      mfaEnabled: false,
    });

    expect(mockUpsertUser).toHaveBeenCalledWith({
      clerkUserId: CLERK_USER_ID,
      email: "test@example.com",
      name: "Test User",
      mfaEnabled: false,
    });
    expect(result.id).toBe(USER_ID);
    expect(result.email).toBe("test@example.com");
  });

  it("is idempotent — calling twice with same data calls upsert twice without error", async () => {
    mockUpsertUser.mockResolvedValue(fakeUserRow as never);

    await upsertUserFromClerk({
      clerkUserId: CLERK_USER_ID,
      email: "test@example.com",
      name: "Test User",
      mfaEnabled: false,
    });
    await upsertUserFromClerk({
      clerkUserId: CLERK_USER_ID,
      email: "test@example.com",
      name: "Test User",
      mfaEnabled: false,
    });

    expect(mockUpsertUser).toHaveBeenCalledTimes(2);
  });

  it("returns activeOrganizationId from the DB row", async () => {
    const userWithActiveOrg = { ...fakeUserRow, activeOrganizationId: ORG_ID };
    mockUpsertUser.mockResolvedValueOnce(userWithActiveOrg as never);

    const result = await upsertUserFromClerk({
      clerkUserId: CLERK_USER_ID,
      email: "test@example.com",
      name: "Test User",
      mfaEnabled: false,
    });

    expect(result.activeOrganizationId).toBe(ORG_ID);
  });
});

// ─── resolveUserByClerkId ─────────────────────────────────────────────────────

describe("resolveUserByClerkId", () => {
  it("returns null when no user exists for the given Clerk ID", async () => {
    mockFindByClerkId.mockResolvedValueOnce(null);
    const result = await resolveUserByClerkId("user_nonexistent");
    expect(result).toBeNull();
  });

  it("returns a UserRecord when the user exists", async () => {
    mockFindByClerkId.mockResolvedValueOnce(fakeUserRow as never);
    const result = await resolveUserByClerkId(CLERK_USER_ID);
    expect(result).not.toBeNull();
    expect(result!.clerkUserId).toBe(CLERK_USER_ID);
  });
});

// ─── listMembershipsForUser ───────────────────────────────────────────────────

describe("listMembershipsForUser", () => {
  it("returns formatted membership list with org data", async () => {
    mockFindMembershipsForUser.mockResolvedValueOnce([
      {
        id: "mem-1",
        organizationId: ORG_ID,
        userId: USER_ID,
        role: "OWNER" as const,
        createdAt: new Date(),
        organization: {
          id: ORG_ID,
          name: "Apex Sports",
          type: "AGENCY" as const,
          clerkOrgId: CLERK_ORG_ID,
        },
      },
    ] as never);

    const result = await listMembershipsForUser(USER_ID);

    expect(result).toHaveLength(1);
    expect(result[0]!.orgId).toBe(ORG_ID);
    expect(result[0]!.orgName).toBe("Apex Sports");
    expect(result[0]!.role).toBe("OWNER");
  });

  it("returns empty array when user has no memberships", async () => {
    mockFindMembershipsForUser.mockResolvedValueOnce([]);
    const result = await listMembershipsForUser(USER_ID);
    expect(result).toHaveLength(0);
  });
});

// ─── updateActiveOrganization ─────────────────────────────────────────────────

describe("updateActiveOrganization", () => {
  it("calls setUserActiveOrg with the given org ID", async () => {
    mockSetUserActiveOrg.mockResolvedValueOnce({} as never);
    await updateActiveOrganization(USER_ID, ORG_ID);
    expect(mockSetUserActiveOrg).toHaveBeenCalledWith(USER_ID, ORG_ID);
  });

  it("calls setUserActiveOrg with null to clear active org", async () => {
    mockSetUserActiveOrg.mockResolvedValueOnce({} as never);
    await updateActiveOrganization(USER_ID, null);
    expect(mockSetUserActiveOrg).toHaveBeenCalledWith(USER_ID, null);
  });
});

// ─── syncMembershipFromClerkWebhook ──────────────────────────────────────────

describe("syncMembershipFromClerkWebhook", () => {
  it("upserts membership and returns OrgMembershipRecord when org and user exist", async () => {
    mockFindOrgByClerkOrgId.mockResolvedValueOnce({
      id: ORG_ID,
      clerkOrgId: CLERK_ORG_ID,
      name: "Apex",
      type: "AGENCY" as const,
    } as never);
    mockFindByClerkId.mockResolvedValueOnce(fakeUserRow as never);
    mockFindPendingInvitationByOrgAndEmail.mockResolvedValueOnce(null);
    mockUpsertMembership.mockResolvedValueOnce({
      id: "mem-1",
      organizationId: ORG_ID,
      userId: USER_ID,
      role: "ADVISOR" as const,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: CLERK_USER_ID,
      role: "ADVISOR",
    });

    expect(result).not.toBeNull();
    expect(result!.role).toBe("ADVISOR");
    expect(mockUpsertMembership).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      userId: USER_ID,
      role: "ADVISOR",
    });
  });

  it("returns null (no-op) when org does not exist yet", async () => {
    mockFindOrgByClerkOrgId.mockResolvedValueOnce(null);

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: "org_unknown",
      clerkUserId: CLERK_USER_ID,
      role: "ADVISOR",
    });

    expect(result).toBeNull();
    expect(mockUpsertMembership).not.toHaveBeenCalled();
  });

  it("returns null (no-op) when user does not exist yet", async () => {
    mockFindOrgByClerkOrgId.mockResolvedValueOnce({
      id: ORG_ID,
      clerkOrgId: CLERK_ORG_ID,
      name: "Apex",
      type: "AGENCY" as const,
    } as never);
    mockFindByClerkId.mockResolvedValueOnce(null);

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: "user_not_yet_synced",
      role: "ADVISOR",
    });

    expect(result).toBeNull();
    expect(mockUpsertMembership).not.toHaveBeenCalled();
  });
});

// ─── removeMembershipFromClerkWebhook ────────────────────────────────────────

describe("removeMembershipFromClerkWebhook", () => {
  it("deletes membership when org and user both exist", async () => {
    mockFindOrgByClerkOrgId.mockResolvedValueOnce({
      id: ORG_ID,
      clerkOrgId: CLERK_ORG_ID,
      name: "Apex",
      type: "AGENCY" as const,
    } as never);
    mockFindByClerkId.mockResolvedValueOnce(fakeUserRow as never);
    mockDeleteMembership.mockResolvedValueOnce({ count: 1 } as never);

    await removeMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: CLERK_USER_ID,
    });

    expect(mockDeleteMembership).toHaveBeenCalledWith(ORG_ID, USER_ID);
  });

  it("is a no-op when org does not exist", async () => {
    mockFindOrgByClerkOrgId.mockResolvedValueOnce(null);

    await removeMembershipFromClerkWebhook({
      clerkOrgId: "org_unknown",
      clerkUserId: CLERK_USER_ID,
    });

    expect(mockDeleteMembership).not.toHaveBeenCalled();
  });

  it("is a no-op when user does not exist", async () => {
    mockFindOrgByClerkOrgId.mockResolvedValueOnce({
      id: ORG_ID,
      clerkOrgId: CLERK_ORG_ID,
      name: "Apex",
      type: "AGENCY" as const,
    } as never);
    mockFindByClerkId.mockResolvedValueOnce(null);

    await removeMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: "user_unknown",
    });

    expect(mockDeleteMembership).not.toHaveBeenCalled();
  });
});

// ─── getMembershipForOrg ──────────────────────────────────────────────────────

describe("getMembershipForOrg", () => {
  it("returns null when no membership exists", async () => {
    mockFindMembershipByOrgUser.mockResolvedValueOnce(null);
    const result = await getMembershipForOrg(ORG_ID, USER_ID);
    expect(result).toBeNull();
  });

  it("returns an OrgMembershipRecord with correct field mapping", async () => {
    mockFindMembershipByOrgUser.mockResolvedValueOnce({
      id: "mem-1",
      organizationId: ORG_ID,
      userId: USER_ID,
      role: "REVIEWER" as const,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    const result = await getMembershipForOrg(ORG_ID, USER_ID);

    expect(result).not.toBeNull();
    expect(result!.orgId).toBe(ORG_ID);
    expect(result!.role).toBe("REVIEWER");
  });
});

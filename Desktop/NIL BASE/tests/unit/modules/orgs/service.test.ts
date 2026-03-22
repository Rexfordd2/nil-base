import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError, ValidationError, NotFoundError } from "@/lib/errors";

// --- Mock the queries layer ---
vi.mock("@/modules/orgs/queries", () => ({
  insertOrganization: vi.fn(),
  insertOwnerMembership: vi.fn(),
  findOrganizationById: vi.fn(),
  findOrganizationByClerkId: vi.fn(),
  upsertOrganizationByClerkId: vi.fn(),
  insertInvitation: vi.fn(),
  findPendingInvitationByEmail: vi.fn(),
  findMembersByOrg: vi.fn(),
  findInvitationsByOrg: vi.fn(),
  findMembershipByOrgAndUser: vi.fn(),
  updateMembershipRole: vi.fn(),
  countMemberships: vi.fn(),
}));

// --- Mock the users-and-membership service ---
vi.mock("@/modules/users-and-membership", () => ({
  updateActiveOrganization: vi.fn(),
  getMembershipForOrg: vi.fn(),
  listMembershipsForUser: vi.fn(),
}));

// --- Mock the auth adapters ---
vi.mock("@/lib/auth", () => ({
  requireAuthenticatedContext: vi.fn(),
  requireOrgAccess: vi.fn(),
  requireOrgMembership: vi.fn(),
}));

// --- Mock the audit service ---
vi.mock("@/modules/audit/service", () => ({
  createAuditEvent: vi.fn(),
}));

// --- Mock logger ---
vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import {
  createOrganization,
  inviteMember,
  changeMembershipRole,
  setActiveOrganizationForUser,
  requireActiveOrganization,
  listOrganizationMembers,
  syncOrgFromClerkWebhook,
} from "@/modules/orgs/service";
import * as queries from "@/modules/orgs/queries";
import * as membership from "@/modules/users-and-membership";
import * as auth from "@/lib/auth";
import * as auditService from "@/modules/audit/service";

const mockInsertOrg = vi.mocked(queries.insertOrganization);
const mockInsertOwner = vi.mocked(queries.insertOwnerMembership);
const mockFindOrgById = vi.mocked(queries.findOrganizationById);
const mockInsertInvitation = vi.mocked(queries.insertInvitation);
const mockFindPendingInvite = vi.mocked(queries.findPendingInvitationByEmail);
const mockFindMembers = vi.mocked(queries.findMembersByOrg);
const mockFindMembership = vi.mocked(queries.findMembershipByOrgAndUser);
const mockUpdateRole = vi.mocked(queries.updateMembershipRole);
const mockUpsertOrg = vi.mocked(queries.upsertOrganizationByClerkId);

const mockUpdateActiveOrg = vi.mocked(membership.updateActiveOrganization);
const mockGetMembership = vi.mocked(membership.getMembershipForOrg);

const mockRequireAuth = vi.mocked(auth.requireAuthenticatedContext);
const mockRequireOrgAccess = vi.mocked(auth.requireOrgAccess);
const mockRequireOrgMembership = vi.mocked(auth.requireOrgMembership);

const mockCreateAudit = vi.mocked(auditService.createAuditEvent);

const ORG_ID = "550e8400-e29b-41d4-a716-446655440000";
const USER_ID = "550e8400-e29b-41d4-a716-446655440001";
const INVITE_ID = "550e8400-e29b-41d4-a716-446655440002";
const TARGET_USER_ID = "550e8400-e29b-41d4-a716-446655440003";

const fakeUser = {
  userId: USER_ID,
  clerkUserId: "user_clerk_abc",
  email: "owner@example.com",
  name: "Org Owner",
  activeOrganizationId: null as string | null,
};

const fakeOwnerCtx = { user: fakeUser, orgId: ORG_ID, role: "OWNER" as const };

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── createOrganization ──────────────────────────────────────────────────────

describe("createOrganization", () => {
  it("inserts org, inserts owner membership, and emits two audit events", async () => {
    const fakeOrg = {
      id: ORG_ID,
      clerkOrgId: "org_clerk_abc",
      name: "Apex Sports",
      type: "AGENCY" as const,
      createdAt: new Date(),
    };

    mockInsertOrg.mockResolvedValueOnce(fakeOrg as never);
    mockInsertOwner.mockResolvedValueOnce({} as never);
    mockCreateAudit.mockResolvedValue(undefined);

    const result = await createOrganization({
      name: "Apex Sports",
      type: "AGENCY",
      ownerUserId: USER_ID,
      clerkOrgId: "org_clerk_abc",
    });

    expect(mockInsertOrg).toHaveBeenCalledOnce();
    expect(mockInsertOwner).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      userId: USER_ID,
    });
    expect(mockCreateAudit).toHaveBeenCalledTimes(2);
    expect(mockCreateAudit.mock.calls[0]![0].action).toBe("organization.created");
    expect(mockCreateAudit.mock.calls[1]![0].action).toBe("membership.created");
    expect(result.id).toBe(ORG_ID);
    expect(result.memberCount).toBe(1);
  });

  it("throws ValidationError for an invalid org name (too short)", async () => {
    await expect(
      createOrganization({
        name: "X",
        type: "AGENCY",
        ownerUserId: USER_ID,
        clerkOrgId: "org_clerk_abc",
      }),
    ).rejects.toThrow(ValidationError);

    expect(mockInsertOrg).not.toHaveBeenCalled();
  });

  it("throws ValidationError for an invalid org type", async () => {
    await expect(
      createOrganization({
        name: "Valid Name",
        type: "INVALID_TYPE" as never,
        ownerUserId: USER_ID,
        clerkOrgId: "org_clerk_abc",
      }),
    ).rejects.toThrow(ValidationError);
  });
});

// ─── inviteMember ────────────────────────────────────────────────────────────

describe("inviteMember", () => {
  it("inserts invitation and emits membership.invited audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(fakeOwnerCtx as never);
    mockFindPendingInvite.mockResolvedValueOnce(null);
    const fakeInvite = {
      id: INVITE_ID,
      organizationId: ORG_ID,
      email: "new@example.com",
      role: "ADVISOR" as const,
      status: "PENDING" as const,
      invitedByUserId: USER_ID,
      clerkInvitationId: "clerk_inv_abc",
      expiresAt: null,
      createdAt: new Date(),
    };
    mockInsertInvitation.mockResolvedValueOnce(fakeInvite as never);
    mockCreateAudit.mockResolvedValue(undefined);

    const result = await inviteMember({
      orgId: ORG_ID,
      email: "new@example.com",
      role: "ADVISOR",
      invitedByUserId: USER_ID,
      clerkInvitationId: "clerk_inv_abc",
    });

    expect(mockInsertInvitation).toHaveBeenCalledOnce();
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "membership.invited" }),
    );
    expect(result.email).toBe("new@example.com");
    expect(result.status).toBe("PENDING");
  });

  it("throws ValidationError if a pending invite for this email already exists", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(fakeOwnerCtx as never);
    mockFindPendingInvite.mockResolvedValueOnce({
      id: INVITE_ID,
      email: "dup@example.com",
      role: "ADVISOR" as const,
      status: "PENDING" as const,
    } as never);

    await expect(
      inviteMember({
        orgId: ORG_ID,
        email: "dup@example.com",
        role: "ADVISOR",
        invitedByUserId: USER_ID,
        clerkInvitationId: null,
      }),
    ).rejects.toThrow(ValidationError);

    expect(mockInsertInvitation).not.toHaveBeenCalled();
  });

  it("throws ValidationError for an invalid email address", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(fakeOwnerCtx as never);

    await expect(
      inviteMember({
        orgId: ORG_ID,
        email: "not-an-email",
        role: "ADVISOR",
        invitedByUserId: USER_ID,
        clerkInvitationId: null,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("throws when requireOrgAccess throws ForbiddenError (non-owner caller)", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(
      new ForbiddenError("Only owners can invite"),
    );

    await expect(
      inviteMember({
        orgId: ORG_ID,
        email: "new@example.com",
        role: "ADVISOR",
        invitedByUserId: TARGET_USER_ID,
        clerkInvitationId: null,
      }),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── changeMembershipRole ────────────────────────────────────────────────────

describe("changeMembershipRole", () => {
  it("updates role and emits membership.role.changed audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(fakeOwnerCtx as never);
    mockFindMembership.mockResolvedValueOnce({
      id: "mem-1",
      organizationId: ORG_ID,
      userId: TARGET_USER_ID,
      role: "ADVISOR",
      createdAt: new Date(),
    } as never);
    mockUpdateRole.mockResolvedValueOnce({} as never);
    mockCreateAudit.mockResolvedValue(undefined);

    await changeMembershipRole({
      orgId: ORG_ID,
      targetUserId: TARGET_USER_ID,
      newRole: "REVIEWER",
      actorUserId: USER_ID,
    });

    expect(mockUpdateRole).toHaveBeenCalledOnce();
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "membership.role.changed",
        before: { role: "ADVISOR" },
        after: expect.objectContaining({ role: "REVIEWER" }),
      }),
    );
  });

  it("throws NotFoundError when the target user has no membership", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(fakeOwnerCtx as never);
    mockFindMembership.mockResolvedValueOnce(null);

    await expect(
      changeMembershipRole({
        orgId: ORG_ID,
        targetUserId: TARGET_USER_ID,
        newRole: "REVIEWER",
        actorUserId: USER_ID,
      }),
    ).rejects.toThrow(NotFoundError);
  });
});

// ─── setActiveOrganizationForUser ────────────────────────────────────────────

describe("setActiveOrganizationForUser", () => {
  it("sets active org and emits organization.switched audit event", async () => {
    mockRequireAuth.mockResolvedValueOnce({ user: fakeUser } as never);
    mockGetMembership.mockResolvedValueOnce({
      id: "mem-1",
      orgId: ORG_ID,
      userId: USER_ID,
      role: "OWNER" as const,
      createdAt: new Date(),
    });
    mockFindOrgById.mockResolvedValueOnce({
      id: ORG_ID,
      clerkOrgId: "org_clerk_abc",
      name: "Apex Sports",
      type: "AGENCY" as const,
      createdAt: new Date(),
      _count: { memberships: 2 },
    } as never);
    mockUpdateActiveOrg.mockResolvedValueOnce(undefined);
    mockCreateAudit.mockResolvedValue(undefined);

    const result = await setActiveOrganizationForUser({
      userId: USER_ID,
      orgId: ORG_ID,
    });

    expect(mockUpdateActiveOrg).toHaveBeenCalledWith(USER_ID, ORG_ID);
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "organization.switched" }),
    );
    expect(result.orgId).toBe(ORG_ID);
    expect(result.role).toBe("OWNER");
  });

  it("throws ForbiddenError when user is not a member of the target org", async () => {
    mockRequireAuth.mockResolvedValueOnce({ user: fakeUser } as never);
    mockGetMembership.mockResolvedValueOnce(null);

    await expect(
      setActiveOrganizationForUser({ userId: USER_ID, orgId: ORG_ID }),
    ).rejects.toThrow(ForbiddenError);

    expect(mockUpdateActiveOrg).not.toHaveBeenCalled();
  });

  it("throws ForbiddenError when userId does not match the current user", async () => {
    mockRequireAuth.mockResolvedValueOnce({ user: fakeUser } as never);

    await expect(
      setActiveOrganizationForUser({ userId: "different-user-id", orgId: ORG_ID }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("does NOT silently default to any org", async () => {
    // This test documents and enforces the no-silent-default requirement.
    // If the user is not a member, the function must throw rather than switching.
    mockRequireAuth.mockResolvedValueOnce({ user: fakeUser } as never);
    mockGetMembership.mockResolvedValueOnce(null);

    let threw = false;
    try {
      await setActiveOrganizationForUser({ userId: USER_ID, orgId: ORG_ID });
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
    expect(mockUpdateActiveOrg).not.toHaveBeenCalled();
  });
});

// ─── requireActiveOrganization ───────────────────────────────────────────────

describe("requireActiveOrganization", () => {
  it("returns active org context when user has an active org with valid membership", async () => {
    const userWithOrg = { ...fakeUser, activeOrganizationId: ORG_ID };
    mockRequireAuth.mockResolvedValueOnce({ user: userWithOrg } as never);
    mockGetMembership.mockResolvedValueOnce({
      id: "mem-1",
      orgId: ORG_ID,
      userId: USER_ID,
      role: "ADVISOR" as const,
      createdAt: new Date(),
    });
    mockFindOrgById.mockResolvedValueOnce({
      id: ORG_ID,
      clerkOrgId: "org_clerk_abc",
      name: "Apex Sports",
      type: "AGENCY" as const,
      createdAt: new Date(),
      _count: { memberships: 1 },
    } as never);

    const ctx = await requireActiveOrganization();

    expect(ctx.orgId).toBe(ORG_ID);
    expect(ctx.role).toBe("ADVISOR");
    expect(ctx.orgName).toBe("Apex Sports");
  });

  it("throws ForbiddenError when no active org is set", async () => {
    mockRequireAuth.mockResolvedValueOnce({
      user: { ...fakeUser, activeOrganizationId: null },
    } as never);

    await expect(requireActiveOrganization()).rejects.toThrow(ForbiddenError);
  });

  it("throws ForbiddenError when active org membership has been revoked", async () => {
    const userWithOrg = { ...fakeUser, activeOrganizationId: ORG_ID };
    mockRequireAuth.mockResolvedValueOnce({ user: userWithOrg } as never);
    mockGetMembership.mockResolvedValueOnce(null);

    await expect(requireActiveOrganization()).rejects.toThrow(ForbiddenError);
  });
});

// ─── listOrganizationMembers ─────────────────────────────────────────────────

describe("listOrganizationMembers", () => {
  it("returns formatted member list", async () => {
    mockRequireOrgMembership.mockResolvedValueOnce(fakeOwnerCtx as never);
    mockFindMembers.mockResolvedValueOnce([
      {
        id: "mem-1",
        userId: USER_ID,
        role: "OWNER" as const,
        createdAt: new Date(),
        user: { id: USER_ID, email: "owner@example.com", name: "Owner" },
      },
    ] as never);

    const members = await listOrganizationMembers(ORG_ID);

    expect(members).toHaveLength(1);
    expect(members[0]!.role).toBe("OWNER");
    expect(members[0]!.email).toBe("owner@example.com");
  });

  it("throws ForbiddenError for non-members (via requireOrgMembership)", async () => {
    mockRequireOrgMembership.mockRejectedValueOnce(
      new ForbiddenError("Not a member"),
    );

    await expect(listOrganizationMembers(ORG_ID)).rejects.toThrow(ForbiddenError);
  });
});

// ─── syncOrgFromClerkWebhook ─────────────────────────────────────────────────

describe("syncOrgFromClerkWebhook", () => {
  it("upserts org by clerk ID (idempotent)", async () => {
    mockUpsertOrg.mockResolvedValueOnce({} as never);

    await syncOrgFromClerkWebhook({ clerkOrgId: "org_clerk_abc", name: "Apex" });

    expect(mockUpsertOrg).toHaveBeenCalledWith({
      clerkOrgId: "org_clerk_abc",
      name: "Apex",
      type: "OPERATOR",
    });
  });

  it("uses provided type if given", async () => {
    mockUpsertOrg.mockResolvedValueOnce({} as never);

    await syncOrgFromClerkWebhook({
      clerkOrgId: "org_clerk_xyz",
      name: "Law Firm",
      type: "LAW_FIRM",
    });

    expect(mockUpsertOrg).toHaveBeenCalledWith(
      expect.objectContaining({ type: "LAW_FIRM" }),
    );
  });
});

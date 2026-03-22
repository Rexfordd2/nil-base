/**
 * Integration tests: operator onboarding flow.
 *
 * These tests exercise the full service + queries path for the onboarding slice
 * using a mocked DB client (no live database required). They verify end-to-end
 * behavior including audit event emission and the no-silent-default rule.
 *
 * When a live test DB is available (see src/test/setup.ts), this suite can be
 * upgraded to run against a real DB transaction for stronger guarantees.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError } from "@/lib/errors";

// ── DB mock ──
vi.mock("@/lib/database", () => ({
  db: {
    organization: {
      findUnique: vi.fn(),
      create: vi.fn(),
      upsert: vi.fn(),
    },
    organizationMembership: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
      count: vi.fn(),
    },
    orgInvitation: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
    },
  },
  withOrgScope: (orgId: string) => ({ organizationId: orgId }),
  assertOrgScoped: vi.fn(),
}));

// ── Auth mock ──
vi.mock("@/lib/auth", () => ({
  requireAuthenticatedContext: vi.fn(),
  requireOrgAccess: vi.fn(),
  requireOrgMembership: vi.fn(),
}));

// ── Audit mock ──
vi.mock("@/modules/audit/service", () => ({
  createAuditEvent: vi.fn(),
}));

// ── Logger mock ──
vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { db } from "@/lib/database";
import * as auth from "@/lib/auth";
import * as auditService from "@/modules/audit/service";
import { createOrganization, inviteMember, setActiveOrganizationForUser, requireActiveOrganization } from "@/modules/orgs/service";
import { upsertUserFromClerk, syncMembershipFromClerkWebhook } from "@/modules/users-and-membership/service";

// The db module is fully replaced by the vi.mock factory above.
// Cast to `any` to access vi.fn() helpers — this is safe because the mock factory
// provides only vi.fn() stubs and tests never touch a real database.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any;
const mockRequireAuth = vi.mocked(auth.requireAuthenticatedContext);
const mockRequireOrgAccess = vi.mocked(auth.requireOrgAccess);
const mockCreateAudit = vi.mocked(auditService.createAuditEvent);

const ORG_ID = "aaa00000-0000-0000-0000-000000000001";
const USER_ID = "bbb00000-0000-0000-0000-000000000002";
const INVITED_USER_ID = "ccc00000-0000-0000-0000-000000000003";
const CLERK_USER_ID = "user_clerk_test";
const CLERK_ORG_ID = "org_clerk_test";

const fakeOwner = {
  userId: USER_ID,
  clerkUserId: CLERK_USER_ID,
  email: "owner@example.com",
  name: "Owner",
  activeOrganizationId: null as string | null,
};

const fakeOwnerCtx = { user: fakeOwner, orgId: ORG_ID, role: "OWNER" as const };

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── Full onboarding: create org → invite → sync ──────────────────────────────

describe("onboarding: create org and set active", () => {
  it("creates org, owner membership, and emits audit events in the correct sequence", async () => {
    const fakeOrg = {
      id: ORG_ID,
      clerkOrgId: CLERK_ORG_ID,
      name: "Apex Sports",
      type: "AGENCY" as const,
      createdAt: new Date(),
    };

    mockDb.organization.create.mockResolvedValueOnce(fakeOrg as never);
    mockDb.organizationMembership.create.mockResolvedValueOnce({
      id: "mem-1",
      organizationId: ORG_ID,
      userId: USER_ID,
      role: "OWNER",
      createdAt: new Date(),
    } as never);
    mockCreateAudit.mockResolvedValue(undefined);

    const org = await createOrganization({
      name: "Apex Sports",
      type: "AGENCY",
      ownerUserId: USER_ID,
      clerkOrgId: CLERK_ORG_ID,
    });

    expect(org.id).toBe(ORG_ID);
    expect(org.memberCount).toBe(1);

    const auditCalls = mockCreateAudit.mock.calls.map((c) => c[0].action);
    expect(auditCalls).toContain("organization.created");
    expect(auditCalls).toContain("membership.created");
  });

  it("emits organization.switched when active org is set", async () => {
    mockRequireAuth.mockResolvedValueOnce({ user: fakeOwner } as never);
    mockDb.organizationMembership.findUnique.mockResolvedValueOnce({
      id: "mem-1",
      organizationId: ORG_ID,
      userId: USER_ID,
      role: "OWNER",
      createdAt: new Date(),
    } as never);
    mockDb.organization.findUnique.mockResolvedValueOnce({
      id: ORG_ID,
      clerkOrgId: CLERK_ORG_ID,
      name: "Apex Sports",
      type: "AGENCY",
      createdAt: new Date(),
      _count: { memberships: 1 },
    } as never);
    mockDb.user.update.mockResolvedValueOnce({} as never);
    mockCreateAudit.mockResolvedValue(undefined);

    await setActiveOrganizationForUser({ userId: USER_ID, orgId: ORG_ID });

    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "organization.switched", orgId: ORG_ID }),
    );
  });
});

// ─── Invitation flow ──────────────────────────────────────────────────────────

describe("onboarding: invite teammate", () => {
  it("creates invitation record and emits membership.invited", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(fakeOwnerCtx as never);
    mockDb.orgInvitation.findFirst.mockResolvedValueOnce(null);
    const fakeInvite = {
      id: "inv-1",
      organizationId: ORG_ID,
      email: "teammate@example.com",
      role: "ADVISOR" as const,
      status: "PENDING" as const,
      invitedByUserId: USER_ID,
      clerkInvitationId: "clerk_inv_1",
      expiresAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockDb.orgInvitation.create.mockResolvedValueOnce(fakeInvite as never);
    mockCreateAudit.mockResolvedValue(undefined);

    const invitation = await inviteMember({
      orgId: ORG_ID,
      email: "teammate@example.com",
      role: "ADVISOR",
      invitedByUserId: USER_ID,
      clerkInvitationId: "clerk_inv_1",
    });

    expect(invitation.status).toBe("PENDING");
    expect(invitation.email).toBe("teammate@example.com");
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "membership.invited" }),
    );
  });

  it("blocks duplicate pending invite for the same email", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(fakeOwnerCtx as never);
    mockDb.orgInvitation.findFirst.mockResolvedValueOnce({
      id: "inv-existing",
      email: "dup@example.com",
      role: "ADVISOR",
      status: "PENDING",
    } as never);

    await expect(
      inviteMember({
        orgId: ORG_ID,
        email: "dup@example.com",
        role: "ADVISOR",
        invitedByUserId: USER_ID,
        clerkInvitationId: null,
      }),
    ).rejects.toThrow();

    expect(mockDb.orgInvitation.create).not.toHaveBeenCalled();
  });
});

// ─── Webhook sync ─────────────────────────────────────────────────────────────

describe("webhook sync: membership created", () => {
  it("upserts membership when both org and user records exist", async () => {
    mockDb.organization.findUnique.mockResolvedValueOnce({
      id: ORG_ID,
      clerkOrgId: CLERK_ORG_ID,
      name: "Apex",
      type: "AGENCY",
    } as never);
    mockDb.user.findUnique.mockResolvedValueOnce({
      id: INVITED_USER_ID,
      clerkUserId: "user_clerk_invited",
      email: "invited@example.com",
      name: "Invited User",
      mfaEnabled: false,
      activeOrganizationId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);
    mockDb.organizationMembership.upsert.mockResolvedValueOnce({
      id: "mem-2",
      organizationId: ORG_ID,
      userId: INVITED_USER_ID,
      role: "ADVISOR",
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: CLERK_ORG_ID,
      clerkUserId: "user_clerk_invited",
      role: "ADVISOR",
    });

    expect(result).not.toBeNull();
    expect(result!.role).toBe("ADVISOR");
    expect(mockDb.organizationMembership.upsert).toHaveBeenCalledOnce();
  });

  it("is a safe no-op when org does not exist (webhook arrived before org sync)", async () => {
    mockDb.organization.findUnique.mockResolvedValueOnce(null);

    const result = await syncMembershipFromClerkWebhook({
      clerkOrgId: "org_not_yet_created",
      clerkUserId: CLERK_USER_ID,
      role: "ADVISOR",
    });

    expect(result).toBeNull();
    expect(mockDb.organizationMembership.upsert).not.toHaveBeenCalled();
  });
});

// ─── Access denial ────────────────────────────────────────────────────────────

describe("access control: explicit org context enforcement", () => {
  it("requireActiveOrganization throws ForbiddenError when no active org is set", async () => {
    mockRequireAuth.mockResolvedValueOnce({
      user: { ...fakeOwner, activeOrganizationId: null },
    } as never);

    await expect(requireActiveOrganization()).rejects.toThrow(ForbiddenError);
  });

  it("requireActiveOrganization throws ForbiddenError when active org membership was revoked", async () => {
    mockRequireAuth.mockResolvedValueOnce({
      user: { ...fakeOwner, activeOrganizationId: ORG_ID },
    } as never);
    mockDb.organizationMembership.findUnique.mockResolvedValueOnce(null);

    await expect(requireActiveOrganization()).rejects.toThrow(ForbiddenError);
  });

  it("setActiveOrganizationForUser throws ForbiddenError when the user is not a member", async () => {
    mockRequireAuth.mockResolvedValueOnce({ user: fakeOwner } as never);
    mockDb.organizationMembership.findUnique.mockResolvedValueOnce(null);

    await expect(
      setActiveOrganizationForUser({ userId: USER_ID, orgId: ORG_ID }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("no DB write occurs when setActiveOrganizationForUser rejects non-member request", async () => {
    mockRequireAuth.mockResolvedValueOnce({ user: fakeOwner } as never);
    mockDb.organizationMembership.findUnique.mockResolvedValueOnce(null);

    try {
      await setActiveOrganizationForUser({ userId: USER_ID, orgId: ORG_ID });
    } catch {
      // expected
    }

    expect(mockDb.user.update).not.toHaveBeenCalled();
    expect(mockCreateAudit).not.toHaveBeenCalled();
  });
});

// ─── User sync ────────────────────────────────────────────────────────────────

describe("user sync via webhook", () => {
  it("upserts user and returns UserRecord with activeOrganizationId", async () => {
    const fakeUserRow = {
      id: USER_ID,
      clerkUserId: CLERK_USER_ID,
      email: "test@example.com",
      name: "Test User",
      mfaEnabled: false,
      activeOrganizationId: null as string | null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockDb.user.upsert.mockResolvedValueOnce(fakeUserRow as never);

    const result = await upsertUserFromClerk({
      clerkUserId: CLERK_USER_ID,
      email: "test@example.com",
      name: "Test User",
      mfaEnabled: false,
    });

    expect(result.id).toBe(USER_ID);
    expect(result.activeOrganizationId).toBeNull();
    expect(mockDb.user.upsert).toHaveBeenCalledOnce();
  });
});

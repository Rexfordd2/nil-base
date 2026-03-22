import { describe, it, expect, vi, beforeEach } from "vitest";
import { UnauthenticatedError, ForbiddenError } from "@/lib/errors";

vi.mock("@/lib/auth/get-current-user", () => ({
  getCurrentUser: vi.fn(),
}));

// Mock the db client to avoid needing a real database connection.
vi.mock("@/lib/database", () => ({
  db: {
    organizationMembership: {
      findUnique: vi.fn(),
    },
  },
  withOrgScope: (orgId: string) => ({ organizationId: orgId }),
  assertOrgScoped: vi.fn(),
}));

import { requireOrgMembership } from "@/lib/auth/require-org-membership";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { db } from "@/lib/database";

const mockGetCurrentUser = vi.mocked(getCurrentUser);
const mockFindUnique = vi.mocked(
  db.organizationMembership.findUnique,
);

const fakeUser = {
  userId: "550e8400-e29b-41d4-a716-446655440001",
  clerkUserId: "user_clerk_abc123",
  email: "advisor@example.com",
  name: "Test Advisor",
  activeOrganizationId: null as string | null,
};

const ORG_ID = "550e8400-e29b-41d4-a716-446655440000";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("requireOrgMembership", () => {
  it("returns ResolvedOrgContext when user is a member of the org", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(fakeUser);
    mockFindUnique.mockResolvedValueOnce({ role: "ADVISOR" } as never);

    const ctx = await requireOrgMembership(ORG_ID);

    expect(ctx.user).toEqual(fakeUser);
    expect(ctx.orgId).toBe(ORG_ID);
    expect(ctx.role).toBe("ADVISOR");
  });

  it("resolves correctly for each role", async () => {
    const roles = [
      "OWNER",
      "ADVISOR",
      "REVIEWER",
      "VIEWER",
      "ATHLETE",
    ] as const;

    for (const role of roles) {
      mockGetCurrentUser.mockResolvedValueOnce(fakeUser);
      mockFindUnique.mockResolvedValueOnce({ role } as never);

      const ctx = await requireOrgMembership(ORG_ID);
      expect(ctx.role).toBe(role);
    }
  });

  it("throws ForbiddenError when orgId is empty", async () => {
    await expect(requireOrgMembership("")).rejects.toThrow(ForbiddenError);
  });

  it("throws UnauthenticatedError when there is no active session", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(null);
    await expect(requireOrgMembership(ORG_ID)).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it("throws ForbiddenError when the user has no membership in the org", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(fakeUser);
    mockFindUnique.mockResolvedValueOnce(null);
    await expect(requireOrgMembership(ORG_ID)).rejects.toThrow(ForbiddenError);
  });

  it("ForbiddenError for missing membership has code FORBIDDEN", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(fakeUser);
    mockFindUnique.mockResolvedValueOnce(null);

    let caught: ForbiddenError | undefined;
    try {
      await requireOrgMembership(ORG_ID);
    } catch (err) {
      caught = err as ForbiddenError;
    }
    expect(caught?.code).toBe("FORBIDDEN");
  });

  it("queries with the correct organizationId and userId", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(fakeUser);
    mockFindUnique.mockResolvedValueOnce({ role: "OWNER" } as never);

    await requireOrgMembership(ORG_ID);

    expect(mockFindUnique).toHaveBeenCalledWith({
      where: {
        organizationId_userId: {
          organizationId: ORG_ID,
          userId: fakeUser.userId,
        },
      },
      select: { role: true },
    });
  });

  it("does not make a membership DB call when getCurrentUser returns null", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(null);
    try {
      await requireOrgMembership(ORG_ID);
    } catch {
      // expected UnauthenticatedError
    }
    expect(mockFindUnique).not.toHaveBeenCalled();
  });
});

/**
 * Unit tests for athlete portal auth helper (requireAthletePortalContext).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Hoisted mocks ────────────────────────────────────────────────────────────

const { mockGetCurrentUser, mockDbAthleteFirst, mockDbDealFirst } = vi.hoisted(() => ({
  mockGetCurrentUser: vi.fn(),
  mockDbAthleteFirst: vi.fn(),
  mockDbDealFirst: vi.fn(),
}));

vi.mock("@/lib/auth/get-current-user", () => ({
  getCurrentUser: mockGetCurrentUser,
}));

vi.mock("@/lib/database", () => ({
  db: {
    athlete: { findFirst: mockDbAthleteFirst },
    deal: { findFirst: mockDbDealFirst },
  },
  withOrgScope: (orgId: string) => ({ organizationId: orgId }),
}));

import { requireAthletePortalContext } from "@/lib/auth/require-athlete-portal-context";
import { UnauthenticatedError, ForbiddenError } from "@/lib/errors";

const ORG = "org-00000000-0000-0000-0000-000000000001";
const USER = "usr-00000000-0000-0000-0000-000000000001";
const ATHLETE = "ath-00000000-0000-0000-0000-000000000001";
const DEAL = "dea-00000000-0000-0000-0000-000000000001";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("requireAthletePortalContext", () => {
  it("throws UnauthenticatedError when no current user", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    await expect(requireAthletePortalContext(ORG)).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it("throws ForbiddenError when user has no linked athlete record", async () => {
    mockGetCurrentUser.mockResolvedValue({ userId: USER, email: "test@example.com" });
    mockDbAthleteFirst.mockResolvedValue(null);
    await expect(requireAthletePortalContext(ORG)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws ForbiddenError when org is empty string", async () => {
    await expect(requireAthletePortalContext("")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("resolves context when user is linked to an athlete", async () => {
    mockGetCurrentUser.mockResolvedValue({ userId: USER, email: "test@example.com" });
    mockDbAthleteFirst.mockResolvedValue({
      id: ATHLETE,
      firstName: "Jane",
      lastName: "Doe",
      organizationId: ORG,
    });

    const ctx = await requireAthletePortalContext(ORG);

    expect(ctx.userId).toBe(USER);
    expect(ctx.orgId).toBe(ORG);
    expect(ctx.athleteId).toBe(ATHLETE);
    expect(ctx.athleteFirstName).toBe("Jane");
  });

  it("throws ForbiddenError when dealId does not belong to athlete", async () => {
    mockGetCurrentUser.mockResolvedValue({ userId: USER, email: "test@example.com" });
    mockDbAthleteFirst.mockResolvedValue({
      id: ATHLETE,
      firstName: "Jane",
      lastName: "Doe",
      organizationId: ORG,
    });
    mockDbDealFirst.mockResolvedValue(null);

    await expect(requireAthletePortalContext(ORG, DEAL)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("resolves context with dealId when deal belongs to athlete", async () => {
    mockGetCurrentUser.mockResolvedValue({ userId: USER, email: "test@example.com" });
    mockDbAthleteFirst.mockResolvedValue({
      id: ATHLETE,
      firstName: "Jane",
      lastName: "Doe",
      organizationId: ORG,
    });
    mockDbDealFirst.mockResolvedValue({ id: DEAL });

    const ctx = await requireAthletePortalContext(ORG, DEAL);
    expect(ctx.athleteId).toBe(ATHLETE);
  });
});

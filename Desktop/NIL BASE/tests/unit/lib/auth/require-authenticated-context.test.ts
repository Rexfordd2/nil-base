import { describe, it, expect, vi, beforeEach } from "vitest";
import { UnauthenticatedError } from "@/lib/errors";

// Mock the getCurrentUser module before importing the function under test.
vi.mock("@/lib/auth/get-current-user", () => ({
  getCurrentUser: vi.fn(),
}));

import { requireAuthenticatedContext } from "@/lib/auth/require-authenticated-context";
import { getCurrentUser } from "@/lib/auth/get-current-user";

const mockGetCurrentUser = vi.mocked(getCurrentUser);

const fakeUser = {
  userId: "550e8400-e29b-41d4-a716-446655440001",
  clerkUserId: "user_clerk_abc123",
  email: "advisor@example.com",
  name: "Test Advisor",
  activeOrganizationId: null as string | null,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("requireAuthenticatedContext", () => {
  it("returns { user } when a user is authenticated and has an internal record", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(fakeUser);
    const ctx = await requireAuthenticatedContext();
    expect(ctx.user).toEqual(fakeUser);
  });

  it("throws UnauthenticatedError when getCurrentUser returns null (no session)", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(null);
    await expect(requireAuthenticatedContext()).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it("UnauthenticatedError has code UNAUTHENTICATED", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(null);
    let caught: UnauthenticatedError | undefined;
    try {
      await requireAuthenticatedContext();
    } catch (err) {
      caught = err as UnauthenticatedError;
    }
    expect(caught?.code).toBe("UNAUTHENTICATED");
  });

  it("propagates unexpected errors from getCurrentUser", async () => {
    mockGetCurrentUser.mockRejectedValueOnce(new Error("DB connection lost"));
    await expect(requireAuthenticatedContext()).rejects.toThrow(
      "DB connection lost",
    );
  });
});

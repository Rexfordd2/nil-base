import { describe, it, expect } from "vitest";
import { withOrgScope, assertOrgScoped } from "@/lib/database";

describe("withOrgScope", () => {
  it("returns organizationId filter for a valid org ID", () => {
    const orgId = "550e8400-e29b-41d4-a716-446655440000";
    expect(withOrgScope(orgId)).toEqual({ organizationId: orgId });
  });

  it("throws when orgId is an empty string", () => {
    expect(() => withOrgScope("")).toThrow(
      /orgId is required/,
    );
  });

  it("spreading the result into a where clause produces the right shape", () => {
    const orgId = "550e8400-e29b-41d4-a716-446655440000";
    const where = { id: "some-entity-id", ...withOrgScope(orgId) };
    expect(where).toEqual({
      id: "some-entity-id",
      organizationId: orgId,
    });
  });
});

describe("assertOrgScoped", () => {
  it("does not throw for a non-empty string", () => {
    expect(() =>
      assertOrgScoped("550e8400-e29b-41d4-a716-446655440000"),
    ).not.toThrow();
  });

  it("throws for null", () => {
    expect(() => assertOrgScoped(null)).toThrow(/non-empty org ID/);
  });

  it("throws for undefined", () => {
    expect(() => assertOrgScoped(undefined)).toThrow(/non-empty org ID/);
  });

  it("throws for empty string", () => {
    expect(() => assertOrgScoped("")).toThrow(/non-empty org ID/);
  });
});

import { describe, it, expect } from "vitest";
import { assertPermission } from "@/lib/permissions";
import { ForbiddenError } from "@/lib/errors";

describe("assertPermission", () => {
  it("does not throw when the role has the permission", () => {
    expect(() => assertPermission("OWNER", "org:manage")).not.toThrow();
    expect(() => assertPermission("ADVISOR", "deal:create")).not.toThrow();
    expect(() => assertPermission("REVIEWER", "review:assign")).not.toThrow();
    expect(() => assertPermission("VIEWER", "athlete:read")).not.toThrow();
  });

  it("throws ForbiddenError when the role lacks the permission", () => {
    expect(() => assertPermission("VIEWER", "deal:create")).toThrow(
      ForbiddenError,
    );
    expect(() => assertPermission("ATHLETE", "deal:read")).toThrow(
      ForbiddenError,
    );
    expect(() => assertPermission("REVIEWER", "org:manage")).toThrow(
      ForbiddenError,
    );
    expect(() => assertPermission("ADVISOR", "org:manage")).toThrow(
      ForbiddenError,
    );
  });

  it("includes the role and permission in the ForbiddenError message", () => {
    let caught: Error | undefined;
    try {
      assertPermission("VIEWER", "deal:create");
    } catch (err) {
      caught = err as Error;
    }
    expect(caught).toBeInstanceOf(ForbiddenError);
    expect(caught?.message).toContain("VIEWER");
    expect(caught?.message).toContain("deal:create");
  });

  it("thrown error has code FORBIDDEN", () => {
    let caught: ForbiddenError | undefined;
    try {
      assertPermission("ATHLETE", "packet:generate");
    } catch (err) {
      caught = err as ForbiddenError;
    }
    expect(caught?.code).toBe("FORBIDDEN");
  });
});

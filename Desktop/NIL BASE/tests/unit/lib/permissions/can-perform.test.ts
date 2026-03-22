import { describe, it, expect } from "vitest";
import {
  canPerform,
  roleAtLeast,
  ROLE_HIERARCHY,
  type Permission,
} from "@/lib/permissions";
import type { OrgRole } from "@/lib/auth/types";

describe("ROLE_HIERARCHY", () => {
  it("lists roles from highest to lowest privilege", () => {
    expect(ROLE_HIERARCHY).toEqual([
      "OWNER",
      "ADVISOR",
      "REVIEWER",
      "VIEWER",
      "ATHLETE",
    ]);
  });
});

describe("roleAtLeast", () => {
  it("returns true when the role meets the minimum", () => {
    expect(roleAtLeast("OWNER", "OWNER")).toBe(true);
    expect(roleAtLeast("OWNER", "ATHLETE")).toBe(true);
    expect(roleAtLeast("ADVISOR", "VIEWER")).toBe(true);
    expect(roleAtLeast("REVIEWER", "REVIEWER")).toBe(true);
  });

  it("returns false when the role is below the minimum", () => {
    expect(roleAtLeast("VIEWER", "ADVISOR")).toBe(false);
    expect(roleAtLeast("ATHLETE", "REVIEWER")).toBe(false);
    expect(roleAtLeast("REVIEWER", "ADVISOR")).toBe(false);
  });
});

describe("canPerform — OWNER", () => {
  const role: OrgRole = "OWNER";
  const allPermissions: Permission[] = [
    "org:manage",
    "athlete:create",
    "athlete:read",
    "athlete:update",
    "deal:create",
    "deal:read",
    "deal:update",
    "review:assign",
    "review:resolve",
    "document:upload",
    "packet:generate",
    "audit:read",
  ];

  it("can perform every permission", () => {
    for (const permission of allPermissions) {
      expect(canPerform(role, permission)).toBe(true);
    }
  });
});

describe("canPerform — ADVISOR", () => {
  const role: OrgRole = "ADVISOR";

  it("can create and update athletes and deals", () => {
    expect(canPerform(role, "athlete:create")).toBe(true);
    expect(canPerform(role, "athlete:update")).toBe(true);
    expect(canPerform(role, "deal:create")).toBe(true);
    expect(canPerform(role, "deal:update")).toBe(true);
  });

  it("can upload documents and generate packets", () => {
    expect(canPerform(role, "document:upload")).toBe(true);
    expect(canPerform(role, "packet:generate")).toBe(true);
  });

  it("can read athletes and deals", () => {
    expect(canPerform(role, "athlete:read")).toBe(true);
    expect(canPerform(role, "deal:read")).toBe(true);
  });

  it("cannot manage the org", () => {
    expect(canPerform(role, "org:manage")).toBe(false);
  });
});

describe("canPerform — REVIEWER", () => {
  const role: OrgRole = "REVIEWER";

  it("can assign and resolve reviews", () => {
    expect(canPerform(role, "review:assign")).toBe(true);
    expect(canPerform(role, "review:resolve")).toBe(true);
  });

  it("can read the audit trail", () => {
    expect(canPerform(role, "audit:read")).toBe(true);
  });

  it("can read athletes and deals", () => {
    expect(canPerform(role, "athlete:read")).toBe(true);
    expect(canPerform(role, "deal:read")).toBe(true);
  });

  it("cannot create or update athletes, deals, or documents", () => {
    expect(canPerform(role, "athlete:create")).toBe(false);
    expect(canPerform(role, "athlete:update")).toBe(false);
    expect(canPerform(role, "deal:create")).toBe(false);
    expect(canPerform(role, "deal:update")).toBe(false);
    expect(canPerform(role, "document:upload")).toBe(false);
    expect(canPerform(role, "packet:generate")).toBe(false);
  });
});

describe("canPerform — VIEWER", () => {
  const role: OrgRole = "VIEWER";

  it("can read athletes and deals", () => {
    expect(canPerform(role, "athlete:read")).toBe(true);
    expect(canPerform(role, "deal:read")).toBe(true);
  });

  it("cannot write or manage anything", () => {
    expect(canPerform(role, "org:manage")).toBe(false);
    expect(canPerform(role, "athlete:create")).toBe(false);
    expect(canPerform(role, "athlete:update")).toBe(false);
    expect(canPerform(role, "deal:create")).toBe(false);
    expect(canPerform(role, "deal:update")).toBe(false);
    expect(canPerform(role, "review:assign")).toBe(false);
    expect(canPerform(role, "review:resolve")).toBe(false);
    expect(canPerform(role, "document:upload")).toBe(false);
    expect(canPerform(role, "packet:generate")).toBe(false);
    expect(canPerform(role, "audit:read")).toBe(false);
  });
});

describe("canPerform — ATHLETE", () => {
  const role: OrgRole = "ATHLETE";

  it("cannot perform any MVP permission", () => {
    const allPermissions: Permission[] = [
      "org:manage",
      "athlete:create",
      "athlete:read",
      "athlete:update",
      "deal:create",
      "deal:read",
      "deal:update",
      "review:assign",
      "review:resolve",
      "document:upload",
      "packet:generate",
      "audit:read",
    ];
    for (const permission of allPermissions) {
      expect(canPerform(role, permission)).toBe(false);
    }
  });
});

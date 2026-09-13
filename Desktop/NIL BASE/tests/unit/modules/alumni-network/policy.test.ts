import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ requireOrgMembership: vi.fn() }));
vi.mock("@/lib/auth/require-live-session", () => ({ requireLiveSession: vi.fn() }));
import {
  canUseNetwork,
  isNetworkEnabled,
  requireNetworkAccess,
} from "@/modules/alumni-network/access";
import { requireOrgMembership } from "@/lib/auth";
import { requireLiveSession } from "@/lib/auth/require-live-session";
import {
  activitySchema,
  opportunitySchema,
  publicUrl,
  supporterSchema,
} from "@/modules/alumni-network/validators";
import { isNilKind, laneFor, nextStatuses } from "@/modules/alumni-network/catalog";

const orgId = "11111111-1111-4111-8111-111111111111";
const supporterId = "22222222-2222-4222-8222-222222222222";
const base = {
  programId: orgId,
  supporterId,
  kind: "JOB",
  audience: "ADULT_ALUMNI",
  title: "Marketing coordinator",
  description: "Paid work, 20 hours weekly, supervised by the business owner.",
};
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("Alumni Network boundaries", () => {
  it("is disabled unless explicitly enabled and the organization is allowlisted", () => {
    vi.stubEnv("ALUMNI_NETWORK_ENABLED", "true");
    vi.stubEnv("ALUMNI_NETWORK_ORG_IDS", "");
    expect(isNetworkEnabled(orgId)).toBe(false);
    vi.stubEnv("ALUMNI_NETWORK_ORG_IDS", orgId);
    expect(isNetworkEnabled(orgId)).toBe(true);
    expect(isNetworkEnabled(supporterId)).toBe(false);
    vi.stubEnv("ALUMNI_NETWORK_ENABLED", "false");
    expect(isNetworkEnabled(orgId)).toBe(false);
  });
  it("keeps athlete accounts outside the operator directory", () => {
    for (const permission of ["read", "manage", "review"] as const)
      expect(canUseNetwork("ATHLETE", permission)).toBe(false);
    expect(canUseNetwork("VIEWER", "manage")).toBe(false);
    expect(canUseNetwork("ADVISOR", "review")).toBe(false);
    expect(canUseNetwork("REVIEWER", "manage")).toBe(false);
    expect(canUseNetwork("REVIEWER", "review")).toBe(true);
  });
  it("requires a real matching session even if another auth layer supplies a demo user", async () => {
    vi.stubEnv("ALUMNI_NETWORK_ENABLED", "true");
    vi.stubEnv("ALUMNI_NETWORK_ORG_IDS", orgId);
    vi.mocked(requireOrgMembership).mockResolvedValue({
      orgId,
      role: "OWNER",
      user: {
        userId: supporterId,
        clerkUserId: "demo-user",
        name: "Demo",
        email: "demo@example.com",
        activeOrganizationId: orgId,
      },
    });
    vi.mocked(requireLiveSession).mockRejectedValueOnce(new Error("No live session"));
    await expect(requireNetworkAccess(orgId, "manage")).rejects.toThrow("No live session");
    expect(requireLiveSession).toHaveBeenCalledWith("demo-user");
  });
  it("denies a disabled organization before consulting its records", async () => {
    vi.stubEnv("ALUMNI_NETWORK_ENABLED", "false");
    await expect(requireNetworkAccess(orgId, "read")).rejects.toThrow();
    expect(requireOrgMembership).not.toHaveBeenCalled();
  });
  it("keeps career, giving and commercial activities distinct", () => {
    expect(laneFor("JOB")).toBe("Career & mentoring");
    expect(laneFor("PROGRAM_GIFT")).toBe("Program giving");
    expect(isNilKind("IN_KIND")).toBe(false);
    expect(isNilKind("CONTENT")).toBe(true);
    expect(nextStatuses("DRAFT")).not.toContain("READY");
    expect(nextStatuses("unknown")).toEqual([]);
  });
  it("accepts a genuine career opportunity without inventing a NIL fee", () =>
    expect(opportunitySchema.parse(base).compensationCents).toBeUndefined());
  it("requires an amount basis and preserves an hourly rate", () => {
    expect(opportunitySchema.safeParse({ ...base, compensationCents: 2500 }).success).toBe(false);
    expect(
      opportunitySchema.parse({ ...base, compensationCents: 2500, compensationBasis: "HOURLY" })
        .compensationCents,
    ).toBe(2500);
  });
  it("rejects direct athlete donations in the program-giving lane", () =>
    expect(
      opportunitySchema.safeParse({ ...base, kind: "PROGRAM_GIFT", audience: "COLLEGE_ATHLETES" })
        .success,
    ).toBe(false));
  it("requires commercial purpose and deliverables for a brand deal", () => {
    expect(opportunitySchema.safeParse({ ...base, kind: "ENDORSEMENT" }).success).toBe(false);
    expect(
      opportunitySchema.safeParse({
        ...base,
        kind: "ENDORSEMENT",
        businessPurpose: "Promote a restaurant's menu",
        deliverables: "Two approved videos",
      }).success,
    ).toBe(true);
  });
  it("rejects forged role and organization properties", () =>
    expect(
      opportunitySchema.safeParse({ ...base, organizationId: supporterId, role: "OWNER" }).success,
    ).toBe(false));
  it.each([
    "javascript:alert(1)",
    "http://giving.example.com",
    "https://user:password@giving.example.com",
    "https://127.0.0.1",
    "https://10.0.0.1",
    "https://[::1]",
    "https://service.local",
    "https://example.com:8443",
  ])("rejects unsafe destination %s", (url) =>
    expect(publicUrl.safeParse(url).success).toBe(false),
  );
  it("accepts public HTTPS destinations", () =>
    expect(publicUrl.safeParse("https://giving.example.edu/fund").success).toBe(true));
  it("does not treat a pledge as a documented receipt", () => {
    expect(
      activitySchema.safeParse({
        opportunityId: orgId,
        kind: "RECEIPT_RECORDED",
        note: "Reported received",
        amountCents: 10000,
      }).success,
    ).toBe(false);
    expect(
      activitySchema.safeParse({
        opportunityId: orgId,
        kind: "PLEDGE",
        note: "Donor pledged support",
        amountCents: 10000,
      }).success,
    ).toBe(true);
  });
  it("requires participant consent for career outcomes", () => {
    expect(
      activitySchema.safeParse({ opportunityId: orgId, kind: "PLACEMENT", note: "Hired" }).success,
    ).toBe(false);
    expect(
      activitySchema.safeParse({
        opportunityId: orgId,
        kind: "PLACEMENT",
        note: "Hired with permission to record",
        participantId: supporterId,
        permissionConfirmed: true,
      }).success,
    ).toBe(true);
  });
  it("rejects supporter records without permission or with duplicated preferences", () => {
    const s = {
      name: "Alum",
      email: "alum@example.com",
      kind: "ALUM",
      relationshipNotes: "Former student",
      adultConfirmed: true,
      consentNote: "Permission confirmed",
      preferredProgramIds: [orgId],
    };
    expect(supporterSchema.safeParse(s).success).toBe(true);
    expect(supporterSchema.safeParse({ ...s, adultConfirmed: false }).success).toBe(false);
    expect(supporterSchema.safeParse({ ...s, adultConfirmed: true, consentNote: "" }).success).toBe(
      false,
    );
    expect(supporterSchema.safeParse({ ...s, preferredProgramIds: [orgId, orgId] }).success).toBe(
      false,
    );
  });
});

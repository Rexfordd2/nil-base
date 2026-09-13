import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
const mocks = vi.hoisted(() => ({
  member: vi.fn(),
  find: vi.fn(),
  update: vi.fn(),
  count: vi.fn(),
  removePreferences: vi.fn(),
  addPreferences: vi.fn(),
  audit: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
  requireOrgMembership: vi.fn(async (orgId: string) => ({
    orgId,
    role: "OWNER",
    user: { userId: "33333333-3333-4333-8333-333333333333", clerkUserId: "synthetic-session" },
  })),
}));
vi.mock("@/lib/auth/require-live-session", () => ({
  requireLiveSession: vi.fn(async () => undefined),
}));
vi.mock("@/lib/database", () => {
  const client = {
    organizationMembership: { findUnique: mocks.member },
    alumniSupporter: { findUnique: mocks.find, updateMany: mocks.update },
    alumniProgram: { count: mocks.count },
    alumniPreference: { deleteMany: mocks.removePreferences, createMany: mocks.addPreferences },
    auditEvent: { create: mocks.audit },
  };
  return {
    db: {
      ...client,
      $transaction: async (work: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        work(client as unknown as Prisma.TransactionClient),
    },
  };
});
import { getSupporter, updateSupporter } from "@/modules/alumni-network/supporters";
const orgId = "11111111-1111-4111-8111-111111111111",
  id = "22222222-2222-4222-8222-222222222222";
const input = {
  name: "Synthetic adult",
  email: "ALUM@example.org",
  kind: "ALUM",
  company: "Example employer",
  expertise: "Engineering",
  relationshipNotes: "Former student",
  consentNote: "Permission recorded 2026-09-12",
  adultConfirmed: true,
  preferredProgramIds: [orgId],
};
const contact = () => ({
  id,
  organizationId: orgId,
  version: 2,
  archivedAt: null,
  adultAttestedAt: null,
  consentNote: input.consentNote,
  consentRecordedAt: new Date("2026-09-01"),
  preferences: [{ programId: orgId }],
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ALUMNI_NETWORK_ENABLED", "true");
  vi.stubEnv("ALUMNI_NETWORK_ORG_IDS", orgId);
  mocks.member.mockResolvedValue({ role: "OWNER" });
  mocks.find.mockResolvedValue(contact());
  mocks.count.mockResolvedValue(1);
  mocks.update.mockResolvedValue({ count: 1 });
  mocks.audit.mockResolvedValue({});
});
afterEach(() => vi.unstubAllEnvs());
describe("contact revisions", () => {
  it("requires an explicit adult attestation before writing", async () => {
    await expect(
      updateSupporter(orgId, id, 2, { ...input, adultConfirmed: false }),
    ).rejects.toThrow();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("preserves the original consent date and records the first adult attestation", async () => {
    await updateSupporter(orgId, id, 2, input);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: orgId, id, version: 2 },
        data: expect.objectContaining({
          email: "alum@example.org",
          consentRecordedAt: new Date("2026-09-01"),
          adultAttestedAt: expect.any(Date),
        }),
      }),
    );
    expect(mocks.removePreferences).toHaveBeenCalledWith({
      where: { organizationId: orgId, supporterId: id },
    });
    expect(mocks.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "alumni.supporter.revised",
          actorUserId: "33333333-3333-4333-8333-333333333333",
        }),
      }),
    );
  });
  it("rejects a stale edit before changing preferences", async () => {
    await expect(updateSupporter(orgId, id, 1, input)).rejects.toThrow("changed");
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.removePreferences).not.toHaveBeenCalled();
  });
  it("rejects a program absent from this organization", async () => {
    mocks.count.mockResolvedValueOnce(0);
    await expect(updateSupporter(orgId, id, 2, input)).rejects.toThrow("Selected program");
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("does not silently reactivate an archived contact", async () => {
    mocks.find.mockResolvedValueOnce({ ...contact(), archivedAt: new Date() });
    await expect(updateSupporter(orgId, id, 2, input)).rejects.toThrow("archived");
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("checks the database role again before a write", async () => {
    mocks.member.mockResolvedValueOnce({ role: "VIEWER" });
    await expect(updateSupporter(orgId, id, 2, input)).rejects.toThrow();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("propagates audit failure instead of claiming a revision succeeded", async () => {
    mocks.audit.mockRejectedValueOnce(new Error("Audit unavailable"));
    await expect(updateSupporter(orgId, id, 2, input)).rejects.toThrow("Audit unavailable");
  });
  it("does not read an invalid contact identifier", async () => {
    await expect(getSupporter(orgId, "not-an-id")).rejects.toThrow("Contact");
    expect(mocks.find).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { appendTransactionalAudit } from "@/modules/audit/transactional";

const orgId = "11111111-1111-4111-8111-111111111111";
const entityId = "22222222-2222-4222-8222-222222222222";
describe("strict transaction-bound audit", () => {
  it("uses a null human foreign key for a typed system actor", async () => {
    const create = vi.fn().mockResolvedValue({});
    const tx = { auditEvent: { create } } as unknown as Prisma.TransactionClient;
    await appendTransactionalAudit(tx, {
      orgId,
      entityId,
      entityType: "AlumniOpportunity",
      action: "test",
      actor: { kind: "system", name: "alumni-reconciliation" },
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: null,
        metadata: { actorKind: "system", systemActor: "alumni-reconciliation" },
      }),
    });
  });
  it("rejects the legacy system string used as a human UUID", async () => {
    const create = vi.fn();
    const tx = { auditEvent: { create } } as unknown as Prisma.TransactionClient;
    await expect(
      appendTransactionalAudit(tx, {
        orgId,
        entityId,
        entityType: "AlumniOpportunity",
        action: "test",
        actor: { kind: "human", userId: "system" },
      }),
    ).rejects.toThrow();
    expect(create).not.toHaveBeenCalled();
  });
  it("propagates insert failure so the caller can roll back", async () => {
    const tx = {
      auditEvent: { create: vi.fn().mockRejectedValue(new Error("database unavailable")) },
    } as unknown as Prisma.TransactionClient;
    await expect(
      appendTransactionalAudit(tx, {
        orgId,
        entityId,
        entityType: "AlumniOpportunity",
        action: "test",
        actor: { kind: "human", userId: orgId },
      }),
    ).rejects.toThrow("database unavailable");
  });
});

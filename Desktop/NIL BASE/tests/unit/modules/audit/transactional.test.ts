import { describe, it, expect, vi, beforeEach } from "vitest";
import { ValidationError } from "@/lib/errors";
import { SYSTEM_ACTORS } from "@/modules/audit/transactional";

const { mockCreate } = vi.hoisted(() => ({ mockCreate: vi.fn() }));

vi.mock("@/lib/database", () => ({
  db: { $transaction: vi.fn() },
}));

import { appendTransactionalAudit } from "@/modules/audit/transactional";

const ORG_ID = "aaa00000-0000-0000-0000-000000000001";
const USER_ID = "bbb00000-0000-0000-0000-000000000002";
const ENTITY_ID = "ccc00000-0000-0000-0000-000000000003";

describe("appendTransactionalAudit", () => {
  beforeEach(() => {
    mockCreate.mockReset();
    mockCreate.mockResolvedValue({});
  });

  it("stores a human actor as a real user UUID", async () => {
    const tx = { auditEvent: { create: mockCreate } };
    await appendTransactionalAudit(tx as never, {
      orgId: ORG_ID,
      actor: { kind: "human", userId: USER_ID },
      entityType: "Deal",
      entityId: ENTITY_ID,
      action: "deal.status.changed",
    });
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorUserId: USER_ID,
          metadata: expect.objectContaining({ actorKind: "human" }),
        }),
      }),
    );
  });

  it("stores a system actor with a null user FK and systemActor metadata", async () => {
    const tx = { auditEvent: { create: mockCreate } };
    await appendTransactionalAudit(tx as never, {
      orgId: ORG_ID,
      actor: { kind: "system", name: SYSTEM_ACTORS.DOCUMENT_EXTRACT_WORKER },
      entityType: "Document",
      entityId: ENTITY_ID,
      action: "ai.extraction.started",
    });
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorUserId: null,
          metadata: expect.objectContaining({
            actorKind: "system",
            systemActor: SYSTEM_ACTORS.DOCUMENT_EXTRACT_WORKER,
          }),
        }),
      }),
    );
  });

  it("rejects actorUserId 'system' as a human actor", async () => {
    const tx = { auditEvent: { create: mockCreate } };
    await expect(
      appendTransactionalAudit(tx as never, {
        orgId: ORG_ID,
        actor: { kind: "human", userId: "system" },
        entityType: "Document",
        entityId: ENTITY_ID,
        action: "ai.extraction.started",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockCreate).not.toHaveBeenCalled();
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the queries layer to isolate service logic from the database.
vi.mock("@/modules/audit/queries", () => ({
  insertAuditEvent: vi.fn(),
  queryAuditEvents: vi.fn(),
}));

// Mock the logger so tests do not emit log output.
vi.mock("@/lib/observability", () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import {
  createAuditEvent,
  auditCreate,
  auditUpdate,
  auditStatusChange,
  auditFileUpload,
  listAuditEvents,
} from "@/modules/audit/service";
import { insertAuditEvent, queryAuditEvents } from "@/modules/audit/queries";
import { logger } from "@/lib/observability";

const mockInsert = vi.mocked(insertAuditEvent);
const mockQuery = vi.mocked(queryAuditEvents);
const mockLogger = vi.mocked(logger);

const ORG_ID = "550e8400-e29b-41d4-a716-446655440000";
const ACTOR_ID = "550e8400-e29b-41d4-a716-446655440001";
const ENTITY_ID = "550e8400-e29b-41d4-a716-446655440002";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createAuditEvent", () => {
  it("calls insertAuditEvent with mapped field names (orgId → organizationId)", async () => {
    mockInsert.mockResolvedValueOnce({} as never);

    await createAuditEvent({
      orgId: ORG_ID,
      action: "deal.created",
      entityType: "Deal",
      entityId: ENTITY_ID,
      actorUserId: ACTOR_ID,
      after: { title: "Nike Endorsement" },
    });

    expect(mockInsert).toHaveBeenCalledOnce();
    const call = mockInsert.mock.calls[0]![0];
    expect(call.organizationId).toBe(ORG_ID);
    expect(call.action).toBe("deal.created");
    expect(call.entityType).toBe("Deal");
    expect(call.entityId).toBe(ENTITY_ID);
    expect(call.actorUserId).toBe(ACTOR_ID);
    expect(call.after).toEqual({ title: "Nike Endorsement" });
  });

  it("does NOT throw when insertAuditEvent throws", async () => {
    mockInsert.mockRejectedValueOnce(new Error("DB write failed"));
    await expect(
      createAuditEvent({
        orgId: ORG_ID,
        action: "deal.created",
        entityType: "Deal",
        entityId: ENTITY_ID,
      }),
    ).resolves.toBeUndefined();
  });

  it("logs the error when insertAuditEvent throws", async () => {
    mockInsert.mockRejectedValueOnce(new Error("DB write failed"));
    await createAuditEvent({
      orgId: ORG_ID,
      action: "deal.created",
      entityType: "Deal",
      entityId: ENTITY_ID,
    });
    expect(mockLogger.error).toHaveBeenCalledOnce();
  });

  it("accepts a null actorUserId for system/worker events", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    await createAuditEvent({
      orgId: ORG_ID,
      action: "document.extracted",
      entityType: "Document",
      entityId: ENTITY_ID,
      // no actorUserId — worker action
    });
    expect(mockInsert).toHaveBeenCalledOnce();
    expect(mockInsert.mock.calls[0]![0].actorUserId).toBeUndefined();
  });
});

describe("auditCreate", () => {
  it("generates action '{entityType}.created'", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    await auditCreate({
      orgId: ORG_ID,
      actorUserId: ACTOR_ID,
      entityType: "Deal",
      entityId: ENTITY_ID,
      after: { title: "New Deal" },
    });
    expect(mockInsert.mock.calls[0]![0].action).toBe("deal.created");
  });

  it("places the after payload in the after field", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    const after = { title: "New Deal", status: "DRAFT" };
    await auditCreate({
      orgId: ORG_ID,
      actorUserId: ACTOR_ID,
      entityType: "Deal",
      entityId: ENTITY_ID,
      after,
    });
    expect(mockInsert.mock.calls[0]![0].after).toEqual(after);
    expect(mockInsert.mock.calls[0]![0].before).toBeUndefined();
  });
});

describe("auditUpdate", () => {
  it("generates action '{entityType}.updated'", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    await auditUpdate({
      orgId: ORG_ID,
      actorUserId: ACTOR_ID,
      entityType: "Athlete",
      entityId: ENTITY_ID,
      before: { eligibilityStatus: "ACTIVE" },
      after: { eligibilityStatus: "TRANSFERRED" },
    });
    expect(mockInsert.mock.calls[0]![0].action).toBe("athlete.updated");
  });

  it("includes before and after payloads", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    const before = { title: "Old Title" };
    const after = { title: "New Title" };
    await auditUpdate({
      orgId: ORG_ID,
      actorUserId: ACTOR_ID,
      entityType: "Deal",
      entityId: ENTITY_ID,
      before,
      after,
    });
    expect(mockInsert.mock.calls[0]![0].before).toEqual(before);
    expect(mockInsert.mock.calls[0]![0].after).toEqual(after);
  });
});

describe("auditStatusChange", () => {
  it("generates action '{entityType}.status.changed'", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    await auditStatusChange({
      orgId: ORG_ID,
      actorUserId: ACTOR_ID,
      entityType: "Deal",
      entityId: ENTITY_ID,
      fromStatus: "DRAFT",
      toStatus: "REVIEW",
    });
    expect(mockInsert.mock.calls[0]![0].action).toBe("deal.status.changed");
  });

  it("encodes fromStatus in before.status and toStatus in after.status", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    await auditStatusChange({
      orgId: ORG_ID,
      actorUserId: ACTOR_ID,
      entityType: "Deal",
      entityId: ENTITY_ID,
      fromStatus: "REVIEW",
      toStatus: "NEEDS_INFO",
    });
    expect(mockInsert.mock.calls[0]![0].before).toEqual({ status: "REVIEW" });
    expect(mockInsert.mock.calls[0]![0].after).toEqual({
      status: "NEEDS_INFO",
    });
  });
});

describe("auditFileUpload", () => {
  const DOC_ID = "550e8400-e29b-41d4-a716-446655440003";

  it("generates action 'document.uploaded'", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    await auditFileUpload({
      orgId: ORG_ID,
      actorUserId: ACTOR_ID,
      documentId: DOC_ID,
      linkedEntityType: "Deal",
      linkedEntityId: ENTITY_ID,
    });
    expect(mockInsert.mock.calls[0]![0].action).toBe("document.uploaded");
  });

  it("uses entityType 'Document' and entityId = documentId", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    await auditFileUpload({
      orgId: ORG_ID,
      actorUserId: ACTOR_ID,
      documentId: DOC_ID,
      linkedEntityType: "Deal",
      linkedEntityId: ENTITY_ID,
    });
    expect(mockInsert.mock.calls[0]![0].entityType).toBe("Document");
    expect(mockInsert.mock.calls[0]![0].entityId).toBe(DOC_ID);
  });

  it("encodes linked entity in the after payload", async () => {
    mockInsert.mockResolvedValueOnce({} as never);
    await auditFileUpload({
      orgId: ORG_ID,
      actorUserId: ACTOR_ID,
      documentId: DOC_ID,
      linkedEntityType: "Athlete",
      linkedEntityId: ENTITY_ID,
    });
    expect(mockInsert.mock.calls[0]![0].after).toEqual({
      linkedEntityType: "Athlete",
      linkedEntityId: ENTITY_ID,
    });
  });
});

describe("listAuditEvents", () => {
  it("maps Prisma organizationId back to orgId in returned records", async () => {
    const fakeEvent = {
      id: "550e8400-e29b-41d4-a716-446655440099",
      organizationId: ORG_ID,
      action: "deal.created",
      entityType: "Deal",
      entityId: ENTITY_ID,
      actorUserId: ACTOR_ID,
      before: null,
      after: { title: "Test Deal" },
      metadata: null,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    };

    mockQuery.mockResolvedValueOnce({ events: [fakeEvent], total: 1 } as never);

    const result = await listAuditEvents({ orgId: ORG_ID });

    expect(result.total).toBe(1);
    expect(result.events[0]!.orgId).toBe(ORG_ID);
    expect(result.events[0]!.action).toBe("deal.created");
    expect(result.events[0]!.after).toEqual({ title: "Test Deal" });
  });

  it("passes pagination and filter options to queryAuditEvents", async () => {
    mockQuery.mockResolvedValueOnce({ events: [], total: 0 } as never);

    await listAuditEvents({
      orgId: ORG_ID,
      entityType: "Deal",
      page: 2,
      pageSize: 25,
    });

    expect(mockQuery).toHaveBeenCalledWith(ORG_ID, {
      entityType: "Deal",
      entityId: undefined,
      actorUserId: undefined,
      fromDate: undefined,
      toDate: undefined,
      page: 2,
      pageSize: 25,
    });
  });
});

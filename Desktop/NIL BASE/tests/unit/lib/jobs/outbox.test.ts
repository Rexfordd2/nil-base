import { describe, it, expect, vi, beforeEach } from "vitest";
import { JOB_NAMES } from "@/lib/jobs/job-names";
import { OUTBOX_STATUSES } from "@/lib/jobs/outbox";

const {
  mockFindMany,
  mockUpdateMany,
  mockUpdate,
  mockFindUnique,
  mockCreate,
} = vi.hoisted(() => ({
  mockFindMany: vi.fn(),
  mockUpdateMany: vi.fn(),
  mockUpdate: vi.fn(),
  mockFindUnique: vi.fn(),
  mockCreate: vi.fn(),
}));

vi.mock("@/lib/database", () => ({
  db: {
    outboxEvent: {
      findMany: mockFindMany,
      updateMany: mockUpdateMany,
      update: mockUpdate,
      findUnique: mockFindUnique,
      create: mockCreate,
    },
  },
}));

vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { dispatchDueOutboxEvents, insertOutboxEvent, retryFailedOutboxEvent } from "@/lib/jobs/outbox";

const ORG_ID = "aaa00000-0000-0000-0000-000000000001";
const DOC_ID = "bbb00000-0000-0000-0000-000000000002";
const DEAL_ID = "ccc00000-0000-0000-0000-000000000003";
const OUTBOX_ID = "ddd00000-0000-0000-0000-000000000004";

describe("insertOutboxEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a pending row when the event key is new", async () => {
    mockFindUnique.mockResolvedValueOnce(null);
    mockCreate.mockResolvedValueOnce({});
    const tx = { outboxEvent: { findUnique: mockFindUnique, create: mockCreate, update: mockUpdate } };
    await insertOutboxEvent(tx as never, {
      organizationId: ORG_ID,
      eventKey: `document.extract:${DOC_ID}`,
      jobName: JOB_NAMES.DOCUMENT_EXTRACT,
      payload: { documentId: DOC_ID, dealId: DEAL_ID, orgId: ORG_ID },
    });
    expect(mockCreate).toHaveBeenCalledOnce();
  });

  it("requeues a FAILED row and leaves DISPATCHED rows alone", async () => {
    mockFindUnique.mockResolvedValueOnce({ id: OUTBOX_ID, status: OUTBOX_STATUSES.FAILED });
    const tx = { outboxEvent: { findUnique: mockFindUnique, create: mockCreate, update: mockUpdate } };
    await insertOutboxEvent(tx as never, {
      organizationId: ORG_ID,
      eventKey: `document.extract:${DOC_ID}`,
      jobName: JOB_NAMES.DOCUMENT_EXTRACT,
      payload: { documentId: DOC_ID, dealId: DEAL_ID, orgId: ORG_ID },
    });
    expect(mockUpdate).toHaveBeenCalledOnce();

    mockFindUnique.mockResolvedValueOnce({ id: OUTBOX_ID, status: OUTBOX_STATUSES.DISPATCHED });
    await insertOutboxEvent(tx as never, {
      organizationId: ORG_ID,
      eventKey: `document.extract:${DOC_ID}`,
      jobName: JOB_NAMES.DOCUMENT_EXTRACT,
      payload: { documentId: DOC_ID, dealId: DEAL_ID, orgId: ORG_ID },
    });
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockUpdate).toHaveBeenCalledOnce();
  });
});

describe("dispatchDueOutboxEvents", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdate.mockResolvedValue({});
  });

  it("recovers an expired DISPATCHING lease and marks DISPATCHED after enqueue", async () => {
    mockFindMany.mockResolvedValueOnce([
      {
        id: OUTBOX_ID,
        jobName: JOB_NAMES.DOCUMENT_EXTRACT,
        payload: { documentId: DOC_ID, dealId: DEAL_ID, orgId: ORG_ID },
        attempts: 1,
        maxAttempts: 8,
      },
    ]);
    mockUpdateMany.mockResolvedValueOnce({ count: 1 });
    const enqueue = vi.fn().mockResolvedValue("job-1");

    const result = await dispatchDueOutboxEvents({
      now: new Date("2026-09-12T12:00:00.000Z"),
      enqueue,
    });

    expect(result).toEqual({ claimed: 1, dispatched: 1, retried: 0, failed: 0 });
    expect(enqueue).toHaveBeenCalledWith(
      JOB_NAMES.DOCUMENT_EXTRACT,
      expect.objectContaining({ documentId: DOC_ID }),
    );
  });

  it("records exhausted failures as FAILED after bounded retries", async () => {
    mockFindMany.mockResolvedValueOnce([
      {
        id: OUTBOX_ID,
        jobName: JOB_NAMES.PACKET_AI_SUMMARY,
        payload: { packetId: DOC_ID, dealId: DEAL_ID, orgId: ORG_ID },
        attempts: 7,
        maxAttempts: 8,
      },
    ]);
    mockUpdateMany.mockResolvedValueOnce({ count: 1 });
    const enqueue = vi.fn().mockRejectedValue(new Date() && new Error("boss down"));

    const result = await dispatchDueOutboxEvents({ enqueue });
    expect(result.failed).toBe(1);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: OUTBOX_STATUSES.FAILED }),
      }),
    );
  });

  it("requeues an exhausted FAILED row on operator retry", async () => {
    mockUpdateMany.mockResolvedValueOnce({ count: 1 });
    const retried = await retryFailedOutboxEvent({
      organizationId: ORG_ID,
      eventKey: `document.extract:${DOC_ID}`,
    });
    expect(retried).toBe(true);
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: ORG_ID,
          status: OUTBOX_STATUSES.FAILED,
        }),
        data: expect.objectContaining({
          status: OUTBOX_STATUSES.PENDING,
          attempts: 0,
        }),
      }),
    );
  });
});

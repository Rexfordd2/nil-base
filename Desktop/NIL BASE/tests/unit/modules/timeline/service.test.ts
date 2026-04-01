/**
 * Unit tests: timeline service.
 *
 * Verifies:
 * - createTimelineEvent writes a record when no dedupeKey is given.
 * - createTimelineEvent skips the insert when dedupeKey already exists (idempotency).
 * - createTimelineEvent never throws — errors are swallowed and logged.
 * - listTimelineEventsForDeal returns events mapped to TimelineEventRecord.
 * - listTimelineEventsForAthlete returns events in chronological order.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mock queries layer ────────────────────────────────────────────────────────
vi.mock("@/modules/timeline/queries", () => ({
  insertTimelineEvent: vi.fn(),
  findTimelineEventsByAthlete: vi.fn(),
  findTimelineEventsByDeal: vi.fn(),
  findTimelineEventByDedupeKey: vi.fn(),
}));

// ── Mock logger ───────────────────────────────────────────────────────────────
vi.mock("@/lib/observability", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import {
  createTimelineEvent,
  listTimelineEventsForDeal,
  listTimelineEventsForAthlete,
} from "@/modules/timeline/service";
import type { TimelineEventType } from "@/modules/timeline/types";
import {
  insertTimelineEvent,
  findTimelineEventsByAthlete,
  findTimelineEventsByDeal,
  findTimelineEventByDedupeKey,
} from "@/modules/timeline/queries";
import { logger } from "@/lib/observability";

const mockInsert = vi.mocked(insertTimelineEvent);
const mockFindByAthlete = vi.mocked(findTimelineEventsByAthlete);
const mockFindByDeal = vi.mocked(findTimelineEventsByDeal);
const mockFindDedupe = vi.mocked(findTimelineEventByDedupeKey);
const mockLogger = vi.mocked(logger);

const ORG_ID = "00000000-0000-0000-0000-000000000001";
const ATHLETE_ID = "00000000-0000-0000-0000-000000000002";
const DEAL_ID = "00000000-0000-0000-0000-000000000003";
const EVENT_ID = "00000000-0000-0000-0000-000000000004";

const OCCURRED = new Date("2025-01-01T10:00:00Z");

interface EventRow {
  id: string;
  organizationId: string;
  athleteId: string;
  dealId: string;
  actorUserId: string | null;
  eventType: TimelineEventType;
  note: string | null;
  occurredAt: Date;
  createdAt: Date;
}

function makeEventRow(overrides: Partial<EventRow> = {}): EventRow {
  return {
    id: EVENT_ID,
    organizationId: ORG_ID,
    athleteId: ATHLETE_ID,
    dealId: DEAL_ID,
    actorUserId: null,
    eventType: "DEAL_OPENED" as TimelineEventType,
    note: null,
    occurredAt: OCCURRED,
    createdAt: OCCURRED,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ─────────────────────────────────────────────────────────────────────────────
describe("createTimelineEvent", () => {
  it("inserts a timeline event when no dedupeKey is provided", async () => {
    mockInsert.mockResolvedValue(makeEventRow());

    await createTimelineEvent({
      orgId: ORG_ID,
      athleteId: ATHLETE_ID,
      eventType: "DEAL_OPENED",
    });

    expect(mockInsert).toHaveBeenCalledOnce();
    expect(mockFindDedupe).not.toHaveBeenCalled();
  });

  it("skips insert when dedupeKey matches an existing record", async () => {
    mockFindDedupe.mockResolvedValue({ id: EVENT_ID });

    await createTimelineEvent({
      orgId: ORG_ID,
      athleteId: ATHLETE_ID,
      eventType: "DEAL_OPENED",
      dedupeKey: "deal.opened:deal-123",
    });

    expect(mockFindDedupe).toHaveBeenCalledWith("deal.opened:deal-123", ORG_ID);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("inserts when dedupeKey is provided but no existing record found", async () => {
    mockFindDedupe.mockResolvedValue(null);
    mockInsert.mockResolvedValue(makeEventRow());

    await createTimelineEvent({
      orgId: ORG_ID,
      athleteId: ATHLETE_ID,
      eventType: "DEAL_SUBMITTED",
      dedupeKey: "deal.submitted:deal-123",
    });

    expect(mockInsert).toHaveBeenCalledOnce();
  });

  it("does not throw when insert fails", async () => {
    mockInsert.mockRejectedValue(new Error("DB error"));

    await expect(
      createTimelineEvent({
        orgId: ORG_ID,
        athleteId: ATHLETE_ID,
        eventType: "DEAL_OPENED",
      }),
    ).resolves.toBeUndefined();

    expect(mockLogger.error).toHaveBeenCalled();
  });

  it("passes dealId, actorUserId, and note through to the insert", async () => {
    mockInsert.mockResolvedValue(makeEventRow());

    await createTimelineEvent({
      orgId: ORG_ID,
      athleteId: ATHLETE_ID,
      dealId: DEAL_ID,
      actorUserId: "actor-uuid",
      eventType: "DEAL_OPENED",
      note: "Deal created via intake form",
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        dealId: DEAL_ID,
        actorUserId: "actor-uuid",
        note: "Deal created via intake form",
      }),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("listTimelineEventsForDeal", () => {
  it("returns events mapped to TimelineEventRecord shape", async () => {
    mockFindByDeal.mockResolvedValue([makeEventRow()]);

    const result = await listTimelineEventsForDeal(ORG_ID, DEAL_ID);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: EVENT_ID,
      orgId: ORG_ID,
      athleteId: ATHLETE_ID,
      dealId: DEAL_ID,
      eventType: "DEAL_OPENED",
      occurredAt: OCCURRED,
    });
  });

  it("returns events in chronological order (query determines order)", async () => {
    const earlier = new Date("2025-01-01T09:00:00Z");
    const later = new Date("2025-01-01T11:00:00Z");
    // Query layer is responsible for sorting; service just maps results
    mockFindByDeal.mockResolvedValue([
      makeEventRow({ id: "a", occurredAt: earlier }),
      makeEventRow({ id: "b", occurredAt: later }),
    ]);

    const result = await listTimelineEventsForDeal(ORG_ID, DEAL_ID);

    expect(result[0]!.occurredAt.getTime()).toBeLessThan(result[1]!.occurredAt.getTime());
  });

  it("returns empty array when no events exist", async () => {
    mockFindByDeal.mockResolvedValue([]);

    const result = await listTimelineEventsForDeal(ORG_ID, DEAL_ID);

    expect(result).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("listTimelineEventsForAthlete", () => {
  it("returns events scoped to the correct athlete and org", async () => {
    mockFindByAthlete.mockResolvedValue([makeEventRow()]);

    const result = await listTimelineEventsForAthlete(ORG_ID, ATHLETE_ID);

    expect(mockFindByAthlete).toHaveBeenCalledWith(ATHLETE_ID, ORG_ID, undefined);
    expect(result[0]).toMatchObject({ athleteId: ATHLETE_ID, orgId: ORG_ID });
  });

  it("passes limit to the query layer", async () => {
    mockFindByAthlete.mockResolvedValue([]);

    await listTimelineEventsForAthlete(ORG_ID, ATHLETE_ID, 20);

    expect(mockFindByAthlete).toHaveBeenCalledWith(ATHLETE_ID, ORG_ID, 20);
  });
});

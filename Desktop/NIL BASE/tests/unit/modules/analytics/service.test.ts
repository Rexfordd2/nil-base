/**
 * Unit tests: analytics service — PRD metric computation.
 *
 * Uses vi.mock to isolate service from DB and auth layers.
 * Verifies metric correctness, edge cases (empty samples, single sample),
 * and that analytics failures never surface to callers.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock("@/lib/auth", () => ({
  requireOrgAccess: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/modules/analytics/queries", () => ({
  insertDealMetricEvent: vi.fn().mockResolvedValue({ id: "m1", eventType: "INTAKE_STARTED", occurredAt: new Date() }),
  hasDealMetricEvent: vi.fn().mockResolvedValue(false),
  countActiveOrgIds: vi.fn().mockResolvedValue([]),
  fetchIntakeReadyPairs: vi.fn().mockResolvedValue([]),
  fetchReviewerFirstTouchEvents: vi.fn().mockResolvedValue([]),
  fetchRevisionStats: vi.fn().mockResolvedValue({ totalEvents: 0, distinctDealIds: [] }),
}));

vi.mock("@/lib/observability", () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

import {
  recordMetricEvent,
  getWeeklyActiveOrgs,
  getIntakeToReadyLatency,
  getCompletenessAtFirstTouch,
  getRevisionsInsideProduct,
  getOrgMetricsSnapshot,
} from "@/modules/analytics/service";
import * as queries from "@/modules/analytics/queries";

const orgId = "00000000-0000-0000-0000-000000000001";
const dealId = "00000000-0000-0000-0000-000000000002";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(queries.hasDealMetricEvent).mockResolvedValue(false);
  vi.mocked(queries.countActiveOrgIds).mockResolvedValue([]);
  vi.mocked(queries.fetchIntakeReadyPairs).mockResolvedValue([]);
  vi.mocked(queries.fetchReviewerFirstTouchEvents).mockResolvedValue([]);
  vi.mocked(queries.fetchRevisionStats).mockResolvedValue({ totalEvents: 0, distinctDealIds: [] });
});

// ─── recordMetricEvent ────────────────────────────────────────────────────────

describe("recordMetricEvent", () => {
  it("inserts an event when onlyIfFirst is false", async () => {
    await recordMetricEvent({ orgId, dealId, eventType: "DEAL_REVISED_INTERNALLY" });
    expect(queries.insertDealMetricEvent).toHaveBeenCalledOnce();
  });

  it("skips insert when onlyIfFirst=true and event already exists", async () => {
    vi.mocked(queries.hasDealMetricEvent).mockResolvedValue(true);
    await recordMetricEvent({ orgId, dealId, eventType: "INTAKE_STARTED" }, { onlyIfFirst: true });
    expect(queries.insertDealMetricEvent).not.toHaveBeenCalled();
  });

  it("inserts when onlyIfFirst=true and no prior event exists", async () => {
    vi.mocked(queries.hasDealMetricEvent).mockResolvedValue(false);
    await recordMetricEvent({ orgId, dealId, eventType: "DEAL_REACHED_READY" }, { onlyIfFirst: true });
    expect(queries.insertDealMetricEvent).toHaveBeenCalledOnce();
  });

  it("does not throw when insert fails — analytics must not block workflows", async () => {
    vi.mocked(queries.insertDealMetricEvent).mockRejectedValue(new Error("DB error"));
    await expect(
      recordMetricEvent({ orgId, dealId, eventType: "INTAKE_STARTED" }),
    ).resolves.toBeUndefined();
  });
});

// ─── getWeeklyActiveOrgs ──────────────────────────────────────────────────────

describe("getWeeklyActiveOrgs", () => {
  it("returns zero count when no active org IDs", async () => {
    vi.mocked(queries.countActiveOrgIds).mockResolvedValue([]);
    const result = await getWeeklyActiveOrgs(orgId);
    expect(result.activeOrgCount).toBe(0);
    expect(result.weekStartIso).toBeTruthy();
    expect(result.weekEndIso).toBeTruthy();
  });

  it("counts distinct active org IDs correctly", async () => {
    vi.mocked(queries.countActiveOrgIds).mockResolvedValue([orgId, "org2", "org3"]);
    const result = await getWeeklyActiveOrgs(orgId);
    expect(result.activeOrgCount).toBe(3);
  });

  it("includes the calling org in the global count", async () => {
    vi.mocked(queries.countActiveOrgIds).mockResolvedValue([orgId]);
    const result = await getWeeklyActiveOrgs(orgId);
    expect(result.activeOrgCount).toBe(1);
  });
});

// ─── getIntakeToReadyLatency ──────────────────────────────────────────────────

describe("getIntakeToReadyLatency", () => {
  it("returns null medians and zero count when no completed deals", async () => {
    const result = await getIntakeToReadyLatency(orgId);
    expect(result.medianMs).toBeNull();
    expect(result.p75Ms).toBeNull();
    expect(result.sampleCount).toBe(0);
    expect(result.samples).toHaveLength(0);
  });

  it("computes correct median from one sample", async () => {
    const intakeAt = new Date("2024-01-01T00:00:00Z");
    const readyAt = new Date("2024-01-08T00:00:00Z"); // 7 days = 604800000 ms
    vi.mocked(queries.fetchIntakeReadyPairs).mockResolvedValue([{ dealId, intakeAt, readyAt }]);

    const result = await getIntakeToReadyLatency(orgId);

    expect(result.sampleCount).toBe(1);
    expect(result.medianMs).toBe(604800000);
    expect(result.samples[0]?.elapsedMs).toBe(604800000);
  });

  it("computes correct median from odd number of samples", async () => {
    const base = new Date("2024-01-01T00:00:00Z");
    const pairs = [1, 2, 3].map((days) => ({
      dealId: `deal-${days}`,
      intakeAt: base,
      readyAt: new Date(base.getTime() + days * 24 * 3600 * 1000),
    }));
    vi.mocked(queries.fetchIntakeReadyPairs).mockResolvedValue(pairs);

    const result = await getIntakeToReadyLatency(orgId);

    expect(result.sampleCount).toBe(3);
    // Sorted: [1d, 2d, 3d]. Median index = floor(3/2) = 1 → 2 days
    expect(result.medianMs).toBe(2 * 24 * 3600 * 1000);
  });

  it("computes p75 correctly from four samples", async () => {
    const base = new Date("2024-01-01T00:00:00Z");
    const pairs = [1, 2, 3, 4].map((days) => ({
      dealId: `deal-${days}`,
      intakeAt: base,
      readyAt: new Date(base.getTime() + days * 24 * 3600 * 1000),
    }));
    vi.mocked(queries.fetchIntakeReadyPairs).mockResolvedValue(pairs);

    const result = await getIntakeToReadyLatency(orgId);

    expect(result.sampleCount).toBe(4);
    // p75 index = floor(4*0.75) = 3 → 4 days
    expect(result.p75Ms).toBe(4 * 24 * 3600 * 1000);
  });
});

// ─── getCompletenessAtFirstTouch ──────────────────────────────────────────────

describe("getCompletenessAtFirstTouch", () => {
  it("returns null percentage when no events recorded", async () => {
    const result = await getCompletenessAtFirstTouch(orgId);
    expect(result.percentComplete).toBeNull();
    expect(result.totalWithTouchRecorded).toBe(0);
  });

  it("returns 100% when all events have isComplete=true", async () => {
    vi.mocked(queries.fetchReviewerFirstTouchEvents).mockResolvedValue([
      { dealId: "d1", metadataJson: { isComplete: true } },
      { dealId: "d2", metadataJson: { isComplete: true } },
    ]);
    const result = await getCompletenessAtFirstTouch(orgId);
    expect(result.percentComplete).toBe(100);
    expect(result.completeCount).toBe(2);
    expect(result.incompleteCount).toBe(0);
  });

  it("returns 0% when all events have isComplete=false", async () => {
    vi.mocked(queries.fetchReviewerFirstTouchEvents).mockResolvedValue([
      { dealId: "d1", metadataJson: { isComplete: false } },
      { dealId: "d2", metadataJson: null },
    ]);
    const result = await getCompletenessAtFirstTouch(orgId);
    expect(result.percentComplete).toBe(0);
    expect(result.incompleteCount).toBe(2);
  });

  it("rounds percentage to nearest integer", async () => {
    vi.mocked(queries.fetchReviewerFirstTouchEvents).mockResolvedValue([
      { dealId: "d1", metadataJson: { isComplete: true } },
      { dealId: "d2", metadataJson: { isComplete: true } },
      { dealId: "d3", metadataJson: { isComplete: false } },
    ]);
    const result = await getCompletenessAtFirstTouch(orgId);
    expect(result.percentComplete).toBe(67); // 2/3 = 66.66... rounds to 67
  });
});

// ─── getRevisionsInsideProduct ────────────────────────────────────────────────

describe("getRevisionsInsideProduct", () => {
  it("returns zero when no revision events", async () => {
    const result = await getRevisionsInsideProduct(orgId);
    expect(result.dealCount).toBe(0);
    expect(result.totalRevisionEvents).toBe(0);
  });

  it("counts distinct deals and total events separately", async () => {
    vi.mocked(queries.fetchRevisionStats).mockResolvedValue({
      totalEvents: 4,
      distinctDealIds: ["d1", "d2"],
    });
    const result = await getRevisionsInsideProduct(orgId);
    expect(result.dealCount).toBe(2);
    expect(result.totalRevisionEvents).toBe(4);
  });
});

// ─── getOrgMetricsSnapshot ────────────────────────────────────────────────────

describe("getOrgMetricsSnapshot", () => {
  it("returns all four metrics in one call", async () => {
    const snapshot = await getOrgMetricsSnapshot(orgId);
    expect(snapshot.orgId).toBe(orgId);
    expect(snapshot.weeklyActiveOrgs).toBeDefined();
    expect(snapshot.intakeToReadyLatency).toBeDefined();
    expect(snapshot.completenessAtTouch).toBeDefined();
    expect(snapshot.revisionsInsideProduct).toBeDefined();
    expect(snapshot.computedAt).toBeTruthy();
  });
});

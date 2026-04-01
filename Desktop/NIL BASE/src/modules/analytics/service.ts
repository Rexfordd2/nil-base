/**
 * analytics — public service functions.
 *
 * All functions:
 * - Call requireOrgAccess before any data read.
 * - Return only org-scoped data.
 * - Implement only the four PRD-defined success metrics.
 * - Never return fake or speculative numbers.
 *
 * recordMetricEvent is also called internally by other domain services
 * (deals, review, packet-builder) to instrument milestones. It does NOT
 * enforce permissions — the caller already did that.
 */
import { requireOrgAccess } from "@/lib/auth";
import {
  insertDealMetricEvent,
  hasDealMetricEvent,
  countActiveOrgIds,
  fetchIntakeReadyPairs,
  fetchReviewerFirstTouchEvents,
  fetchRevisionStats,
} from "./queries";
import type {
  RecordMetricEventInput,
  WeeklyActiveOrgsResult,
  IntakeToReadyLatencyResult,
  CompletenessAtTouchResult,
  RevisionsInsideProductResult,
  OrgMetricsSnapshot,
} from "./types";
import { logger } from "@/lib/observability";

// ─── recordMetricEvent ────────────────────────────────────────────────────────

/**
 * Records a single deal lifecycle metric event.
 * Silently no-ops on DB errors so analytics never blocks the primary workflow.
 *
 * For first-occurrence events (INTAKE_STARTED, REVIEWER_FIRST_TOUCHED,
 * PACKET_FIRST_GENERATED, DEAL_REACHED_READY) the caller should pass
 * onlyIfFirst: true so the signal is recorded at most once per deal.
 */
export async function recordMetricEvent(
  input: RecordMetricEventInput,
  options?: { onlyIfFirst?: boolean },
): Promise<void> {
  try {
    if (options?.onlyIfFirst) {
      const exists = await hasDealMetricEvent(
        input.dealId,
        input.orgId,
        input.eventType,
      );
      if (exists) return;
    }
    await insertDealMetricEvent({
      organizationId: input.orgId,
      dealId: input.dealId,
      eventType: input.eventType,
      metadataJson: input.metadataJson ?? null,
      occurredAt: input.occurredAt ?? new Date(),
    });
  } catch (err) {
    // Analytics failures must never surface to users or block domain workflows.
    logger.warn("analytics.recordMetricEvent: write failed (non-blocking)", {
      err: err instanceof Error ? err.message : String(err),
      orgId: input.orgId,
      dealId: input.dealId,
      eventType: input.eventType,
    });
  }
}

// ─── getWeeklyActiveOrgs ──────────────────────────────────────────────────────

/**
 * PRD Metric 1: Weekly active operator organizations.
 *
 * Counts distinct orgs with at least one actor-attributed audit event
 * in the last 7 calendar days ending at call time.
 *
 * Authorization: org:manage (owner-only access to metric reads).
 */
export async function getWeeklyActiveOrgs(
  orgId: string,
): Promise<WeeklyActiveOrgsResult> {
  await requireOrgAccess(orgId, "org:manage");

  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setUTCDate(now.getUTCDate() - 6);
  weekStart.setUTCHours(0, 0, 0, 0);
  const weekEnd = new Date(now);
  weekEnd.setUTCHours(23, 59, 59, 999);

  const activeIds = await countActiveOrgIds(weekStart, weekEnd);

  return {
    activeOrgCount: activeIds.length,
    weekStartIso: weekStart.toISOString(),
    weekEndIso: weekEnd.toISOString(),
  };
}

// ─── getIntakeToReadyLatency ──────────────────────────────────────────────────

/**
 * PRD Metric 2: Time from initial deal intake to review-ready packet.
 *
 * Primary milestone: Deal.INTAKE_STARTED → Deal.DEAL_REACHED_READY.
 * Returns null medians when no sample exists yet.
 *
 * Authorization: org:manage.
 */
export async function getIntakeToReadyLatency(
  orgId: string,
): Promise<IntakeToReadyLatencyResult> {
  await requireOrgAccess(orgId, "org:manage");

  const pairs = await fetchIntakeReadyPairs(orgId);

  if (pairs.length === 0) {
    return { medianMs: null, p75Ms: null, sampleCount: 0, samples: [] };
  }

  const samples = pairs.map((p) => ({
    dealId: p.dealId,
    intakeAt: p.intakeAt,
    readyAt: p.readyAt,
    elapsedMs: p.readyAt.getTime() - p.intakeAt.getTime(),
  }));

  const sorted = [...samples].sort((a, b) => a.elapsedMs - b.elapsedMs);
  const medianIdx = Math.floor(sorted.length / 2);
  const p75Idx = Math.floor(sorted.length * 0.75);

  return {
    medianMs: sorted[medianIdx]?.elapsedMs ?? null,
    p75Ms: sorted[p75Idx]?.elapsedMs ?? null,
    sampleCount: samples.length,
    samples,
  };
}

// ─── getCompletenessAtFirstTouch ──────────────────────────────────────────────

/**
 * PRD Metric 3: Percentage of deals with complete required fields at first reviewer touch.
 *
 * Reads from REVIEWER_FIRST_TOUCHED events whose metadataJson encodes
 * { isComplete: boolean }.
 *
 * Authorization: org:manage.
 */
export async function getCompletenessAtFirstTouch(
  orgId: string,
): Promise<CompletenessAtTouchResult> {
  await requireOrgAccess(orgId, "org:manage");

  const events = await fetchReviewerFirstTouchEvents(orgId);

  if (events.length === 0) {
    return {
      percentComplete: null,
      completeCount: 0,
      incompleteCount: 0,
      totalWithTouchRecorded: 0,
    };
  }

  let completeCount = 0;
  let incompleteCount = 0;
  for (const evt of events) {
    const meta = evt.metadataJson as { isComplete?: boolean } | null;
    if (meta?.isComplete === true) {
      completeCount++;
    } else {
      incompleteCount++;
    }
  }

  const total = completeCount + incompleteCount;
  return {
    percentComplete: total > 0 ? Math.round((completeCount / total) * 100) : null,
    completeCount,
    incompleteCount,
    totalWithTouchRecorded: total,
  };
}

// ─── getRevisionsInsideProduct ────────────────────────────────────────────────

/**
 * PRD Metric 4: Number of revisions handled inside the product.
 *
 * Counts deals that went through DEAL_REVISED_INTERNALLY at least once.
 *
 * Authorization: org:manage.
 */
export async function getRevisionsInsideProduct(
  orgId: string,
): Promise<RevisionsInsideProductResult> {
  await requireOrgAccess(orgId, "org:manage");

  const stats = await fetchRevisionStats(orgId);

  return {
    dealCount: stats.distinctDealIds.length,
    totalRevisionEvents: stats.totalEvents,
  };
}

// ─── getOrgMetricsSnapshot ────────────────────────────────────────────────────

/**
 * Returns all four PRD metrics in a single call.
 * Authorization: org:manage.
 */
export async function getOrgMetricsSnapshot(
  orgId: string,
): Promise<OrgMetricsSnapshot> {
  await requireOrgAccess(orgId, "org:manage");

  const [weeklyActiveOrgs, intakeToReadyLatency, completenessAtTouch, revisionsInsideProduct] =
    await Promise.all([
      getWeeklyActiveOrgs(orgId),
      getIntakeToReadyLatency(orgId),
      getCompletenessAtFirstTouch(orgId),
      getRevisionsInsideProduct(orgId),
    ]);

  return {
    orgId,
    weeklyActiveOrgs,
    intakeToReadyLatency,
    completenessAtTouch,
    revisionsInsideProduct,
    computedAt: new Date().toISOString(),
  };
}

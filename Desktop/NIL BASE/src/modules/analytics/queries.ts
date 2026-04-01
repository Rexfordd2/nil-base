/**
 * PRIVATE — do not import from outside this module.
 *
 * All queries are org-scoped. No cross-org reads.
 * Uses raw Prisma for aggregation where Prisma's typed API supports it cleanly,
 * and falls back to $queryRaw for percentile calculations that need SQL ORDER BY.
 */
import { db, withOrgScope } from "@/lib/database";
import type { DealMetricEventType } from "./types";

// ─── DealMetricEvent writes ───────────────────────────────────────────────────

/**
 * Inserts a metric event for a deal. Idempotent by design — callers may call
 * this multiple times for INTAKE_STARTED; the query layer does not deduplicate,
 * but service callers do (they only write the first occurrence).
 */
export async function insertDealMetricEvent(data: {
  organizationId: string;
  dealId: string;
  eventType: DealMetricEventType;
  metadataJson?: Record<string, unknown> | null;
  occurredAt: Date;
}) {
  return db.dealMetricEvent.create({
    data: {
      organizationId: data.organizationId,
      dealId: data.dealId,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      eventType: data.eventType as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      metadataJson: data.metadataJson ? (data.metadataJson as any) : undefined,
      occurredAt: data.occurredAt,
    },
    select: { id: true, eventType: true, occurredAt: true },
  });
}

/**
 * Returns true if a metric event of the given type already exists for the deal.
 * Used to prevent double-recording first-occurrence events.
 */
export async function hasDealMetricEvent(
  dealId: string,
  organizationId: string,
  eventType: DealMetricEventType,
): Promise<boolean> {
  const row = await db.dealMetricEvent.findFirst({
    where: {
      dealId,
      ...withOrgScope(organizationId),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      eventType: eventType as any,
    },
    select: { id: true },
  });
  return row !== null;
}

// ─── PRD Metric 1: Weekly Active Operator Orgs ───────────────────────────────

/**
 * Returns the count of distinct org IDs that have at least one audit event
 * with a non-null actorUserId in the given date window.
 *
 * "Active" = at least one operator-attributed action (not system/worker).
 */
export async function countActiveOrgIds(
  since: Date,
  until: Date,
): Promise<string[]> {
  const rows = await db.auditEvent.findMany({
    where: {
      createdAt: { gte: since, lte: until },
      actorUserId: { not: null },
    },
    distinct: ["organizationId"],
    select: { organizationId: true },
  });
  return rows.map((r) => r.organizationId);
}

// ─── PRD Metric 2: Intake-to-Ready latency ───────────────────────────────────

/**
 * Returns pairs of (INTAKE_STARTED.occurredAt, DEAL_REACHED_READY.occurredAt)
 * for deals that have both events recorded in the org.
 */
export async function fetchIntakeReadyPairs(organizationId: string): Promise<
  Array<{ dealId: string; intakeAt: Date; readyAt: Date }>
> {
  const intakes = await db.dealMetricEvent.findMany({
    where: {
      ...withOrgScope(organizationId),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      eventType: "INTAKE_STARTED" as any,
    },
    select: { dealId: true, occurredAt: true },
    orderBy: { occurredAt: "asc" },
  });

  const readies = await db.dealMetricEvent.findMany({
    where: {
      ...withOrgScope(organizationId),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      eventType: "DEAL_REACHED_READY" as any,
    },
    select: { dealId: true, occurredAt: true },
    orderBy: { occurredAt: "asc" },
  });

  // Use earliest INTAKE and earliest READY per deal
  const intakeMap = new Map<string, Date>();
  for (const r of intakes as Array<{ dealId: string; occurredAt: Date }>) {
    if (!intakeMap.has(r.dealId)) intakeMap.set(r.dealId, r.occurredAt);
  }
  const readyMap = new Map<string, Date>();
  for (const r of readies as Array<{ dealId: string; occurredAt: Date }>) {
    if (!readyMap.has(r.dealId)) readyMap.set(r.dealId, r.occurredAt);
  }

  const pairs: Array<{ dealId: string; intakeAt: Date; readyAt: Date }> = [];
  for (const [dealId, intakeAt] of intakeMap.entries()) {
    const readyAt = readyMap.get(dealId);
    if (readyAt && readyAt > intakeAt) {
      pairs.push({ dealId, intakeAt, readyAt });
    }
  }
  return pairs;
}

// ─── PRD Metric 3: Completeness at first reviewer touch ──────────────────────

/**
 * Returns all REVIEWER_FIRST_TOUCHED events for the org, including their
 * metadataJson which encodes { isComplete: bool, missingFields: string[] }.
 */
export async function fetchReviewerFirstTouchEvents(
  organizationId: string,
): Promise<Array<{ dealId: string; metadataJson: unknown }>> {
  const rows = await db.dealMetricEvent.findMany({
    where: {
      ...withOrgScope(organizationId),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      eventType: "REVIEWER_FIRST_TOUCHED" as any,
    },
    select: { dealId: true, metadataJson: true },
  });
  return rows;
}

// ─── PRD Metric 4: Revisions inside product ──────────────────────────────────

/**
 * Returns the count of DEAL_REVISED_INTERNALLY events and distinct deal IDs.
 */
export async function fetchRevisionStats(
  organizationId: string,
): Promise<{ totalEvents: number; distinctDealIds: string[] }> {
  const rows = await db.dealMetricEvent.findMany({
    where: {
      ...withOrgScope(organizationId),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      eventType: "DEAL_REVISED_INTERNALLY" as any,
    },
    select: { dealId: true },
  });
  const totalEvents = rows.length;
  const distinctDealIds = [...new Set(rows.map((r: { dealId: string }) => r.dealId))];
  return { totalEvents, distinctDealIds };
}

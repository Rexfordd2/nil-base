/**
 * timeline — public service functions.
 *
 * All events are append-only. Writes never throw — errors are logged and
 * swallowed to avoid blocking the primary operation (same policy as audit).
 *
 * Idempotency: if a dedupeKey is supplied and a timeline event with that key
 * already exists for the org, the write is silently skipped.
 */
import { logger } from "@/lib/observability";
import {
  insertTimelineEvent,
  findTimelineEventsByAthlete,
  findTimelineEventsByDeal,
  findTimelineEventByDedupeKey,
} from "./queries";
import type { CreateTimelineEventInput, TimelineEventRecord } from "./types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toRecord(row: {
  id: string;
  organizationId: string;
  athleteId: string;
  dealId: string | null;
  actorUserId: string | null;
  eventType: string;
  note: string | null;
  occurredAt: Date;
  createdAt: Date;
}): TimelineEventRecord {
  return {
    id: row.id,
    orgId: row.organizationId,
    athleteId: row.athleteId,
    dealId: row.dealId,
    actorUserId: row.actorUserId,
    eventType: row.eventType as TimelineEventRecord["eventType"],
    note: row.note,
    occurredAt: row.occurredAt,
    createdAt: row.createdAt,
  };
}

// ─── createTimelineEvent (canonical API) ──────────────────────────────────────

/**
 * Creates a single timeline event.
 *
 * Idempotent when dedupeKey is supplied: if a record with the same dedupeKey
 * already exists for this org, the call is silently skipped.
 *
 * Never throws — errors are logged and swallowed.
 */
export async function createTimelineEvent(
  input: CreateTimelineEventInput,
): Promise<void> {
  try {
    // Idempotency check.
    if (input.dedupeKey) {
      const existing = await findTimelineEventByDedupeKey(
        input.dedupeKey,
        input.orgId,
      );
      if (existing) return;
    }

    await insertTimelineEvent({
      organizationId: input.orgId,
      athleteId: input.athleteId,
      dealId: input.dealId ?? null,
      actorUserId: input.actorUserId ?? null,
      eventType: input.eventType,
      note: input.note ?? null,
      occurredAt: input.occurredAt ?? new Date(),
      dedupeKey: input.dedupeKey ?? null,
    });
  } catch (err) {
    logger.error("timeline.createTimelineEvent: write failed", {
      err: err instanceof Error ? err.message : String(err),
      orgId: input.orgId,
      athleteId: input.athleteId,
      eventType: input.eventType,
    });
  }
}

// ─── addTimelineEvent (backwards-compat alias) ────────────────────────────────

/**
 * @deprecated Use createTimelineEvent. Kept for existing call sites.
 */
export async function addTimelineEvent(
  input: CreateTimelineEventInput,
): Promise<void> {
  return createTimelineEvent(input);
}

// ─── listTimelineEventsForAthlete (canonical API) ────────────────────────────

export async function listTimelineEventsForAthlete(
  orgId: string,
  athleteId: string,
  limit?: number,
): Promise<TimelineEventRecord[]> {
  const rows = await findTimelineEventsByAthlete(athleteId, orgId, limit);
  return rows.map(toRecord);
}

// ─── listTimelineEventsForDeal (canonical API) ───────────────────────────────

export async function listTimelineEventsForDeal(
  orgId: string,
  dealId: string,
  limit?: number,
): Promise<TimelineEventRecord[]> {
  const rows = await findTimelineEventsByDeal(dealId, orgId, limit);
  return rows.map(toRecord);
}

// ─── listAthleteTimeline (backwards-compat alias) ────────────────────────────

/**
 * @deprecated Use listTimelineEventsForAthlete.
 */
export async function listAthleteTimeline(
  orgId: string,
  athleteId: string,
  limit?: number,
): Promise<TimelineEventRecord[]> {
  return listTimelineEventsForAthlete(orgId, athleteId, limit);
}

// ─── listDealTimeline (backwards-compat alias) ────────────────────────────────

/**
 * @deprecated Use listTimelineEventsForDeal.
 */
export async function listDealTimeline(
  orgId: string,
  dealId: string,
  limit?: number,
): Promise<TimelineEventRecord[]> {
  return listTimelineEventsForDeal(orgId, dealId, limit);
}

/**
 * timeline — public service functions.
 *
 * All events are append-only. Writes never throw — errors are logged and
 * swallowed to avoid blocking the primary operation (same policy as audit).
 */
import { logger } from "@/lib/observability";
import { insertTimelineEvent, findTimelineEventsByAthlete, findTimelineEventsByDeal } from "./queries";
import type { CreateTimelineEventInput, TimelineEventRecord } from "./types";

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

/**
 * addTimelineEvent — writes a single timeline event.
 * Never throws — errors are logged and swallowed.
 */
export async function addTimelineEvent(input: CreateTimelineEventInput): Promise<void> {
  try {
    await insertTimelineEvent({
      organizationId: input.orgId,
      athleteId: input.athleteId,
      dealId: input.dealId ?? null,
      actorUserId: input.actorUserId ?? null,
      eventType: input.eventType,
      note: input.note ?? null,
      occurredAt: input.occurredAt ?? new Date(),
    });
  } catch (err) {
    logger.error("timeline.addTimelineEvent: write failed", {
      err: err instanceof Error ? err.message : String(err),
      orgId: input.orgId,
      athleteId: input.athleteId,
      eventType: input.eventType,
    });
  }
}

export async function listAthleteTimeline(
  orgId: string,
  athleteId: string,
  limit?: number,
): Promise<TimelineEventRecord[]> {
  const rows = await findTimelineEventsByAthlete(athleteId, orgId, limit);
  return rows.map(toRecord);
}

export async function listDealTimeline(
  orgId: string,
  dealId: string,
  limit?: number,
): Promise<TimelineEventRecord[]> {
  const rows = await findTimelineEventsByDeal(dealId, orgId, limit);
  return rows.map(toRecord);
}

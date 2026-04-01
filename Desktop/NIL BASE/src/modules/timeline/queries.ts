/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include organizationId in the WHERE clause.
 */
import { db } from "@/lib/database";

const SELECT_TIMELINE_EVENT = {
  id: true,
  organizationId: true,
  athleteId: true,
  dealId: true,
  actorUserId: true,
  eventType: true,
  note: true,
  occurredAt: true,
  createdAt: true,
} as const;

export async function insertTimelineEvent(data: {
  organizationId: string;
  athleteId: string;
  dealId?: string | null;
  actorUserId?: string | null;
  eventType: string;
  note?: string | null;
  occurredAt?: Date;
  dedupeKey?: string | null;
}) {
  return db.timelineEvent.create({
    data: {
      organizationId: data.organizationId,
      athleteId: data.athleteId,
      dealId: data.dealId ?? null,
      actorUserId: data.actorUserId ?? null,
      eventType: data.eventType as Parameters<typeof db.timelineEvent.create>[0]["data"]["eventType"],
      note: data.note ?? null,
      occurredAt: data.occurredAt ?? new Date(),
      dedupeKey: data.dedupeKey ?? null,
    },
    select: SELECT_TIMELINE_EVENT,
  });
}

export async function findTimelineEventByDedupeKey(
  dedupeKey: string,
  organizationId: string,
): Promise<{ id: string } | null> {
  return db.timelineEvent.findFirst({
    where: { dedupeKey, organizationId },
    select: { id: true },
  });
}

export async function findTimelineEventsByAthlete(
  athleteId: string,
  organizationId: string,
  limit = 50,
) {
  return db.timelineEvent.findMany({
    where: { athleteId, organizationId },
    select: SELECT_TIMELINE_EVENT,
    orderBy: { occurredAt: "desc" },
    take: limit,
  });
}

export async function findTimelineEventsByDeal(
  dealId: string,
  organizationId: string,
  limit = 50,
) {
  return db.timelineEvent.findMany({
    where: { dealId, organizationId },
    select: SELECT_TIMELINE_EVENT,
    orderBy: { occurredAt: "desc" },
    take: limit,
  });
}

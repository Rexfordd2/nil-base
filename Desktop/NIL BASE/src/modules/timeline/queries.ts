/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include organizationId in the WHERE clause.
 */
import { db } from "@/lib/database";

export async function insertTimelineEvent(data: {
  organizationId: string;
  athleteId: string;
  dealId?: string | null;
  actorUserId?: string | null;
  eventType: string;
  note?: string | null;
  occurredAt?: Date;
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
    },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      dealId: true,
      actorUserId: true,
      eventType: true,
      note: true,
      occurredAt: true,
      createdAt: true,
    },
  });
}

export async function findTimelineEventsByAthlete(
  athleteId: string,
  organizationId: string,
  limit = 50,
) {
  return db.timelineEvent.findMany({
    where: { athleteId, organizationId },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      dealId: true,
      actorUserId: true,
      eventType: true,
      note: true,
      occurredAt: true,
      createdAt: true,
    },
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
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      dealId: true,
      actorUserId: true,
      eventType: true,
      note: true,
      occurredAt: true,
      createdAt: true,
    },
    orderBy: { occurredAt: "desc" },
    take: limit,
  });
}

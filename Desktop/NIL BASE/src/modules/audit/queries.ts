/**
 * PRIVATE — do not import from outside this module.
 *
 * Audit events are APPEND-ONLY.
 * There are intentionally no update or delete queries in this file.
 * Every read query MUST include organizationId in the WHERE clause.
 */
import { db } from "@/lib/database";
import type { Prisma } from "@/generated/prisma";

export async function insertAuditEvent(data: {
  organizationId: string;
  action: string;
  entityType: string;
  entityId: string;
  actorUserId?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}) {
  return db.auditEvent.create({
    data: {
      organizationId: data.organizationId,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId,
      // Conditional spreading to satisfy exactOptionalPropertyTypes.
      // Omitted fields default to null in the DB (nullable columns).
      ...(data.actorUserId !== undefined
        ? { actorUserId: data.actorUserId }
        : {}),
      ...(data.before !== undefined
        ? { before: data.before as Prisma.InputJsonValue }
        : {}),
      ...(data.after !== undefined
        ? { after: data.after as Prisma.InputJsonValue }
        : {}),
      ...(data.metadata !== undefined
        ? { metadata: data.metadata as Prisma.InputJsonValue }
        : {}),
    },
  });
}

export async function queryAuditEvents(
  organizationId: string,
  options?: {
    entityType?: string;
    entityId?: string;
    actorUserId?: string;
    fromDate?: Date;
    toDate?: Date;
    page?: number;
    pageSize?: number;
  },
) {
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, options?.pageSize ?? 50));
  const skip = (page - 1) * pageSize;

  const where: Prisma.AuditEventWhereInput = {
    organizationId,
    ...(options?.entityType !== undefined
      ? { entityType: options.entityType }
      : {}),
    ...(options?.entityId !== undefined ? { entityId: options.entityId } : {}),
    ...(options?.actorUserId !== undefined
      ? { actorUserId: options.actorUserId }
      : {}),
    ...(options?.fromDate !== undefined || options?.toDate !== undefined
      ? {
          createdAt: {
            ...(options?.fromDate !== undefined
              ? { gte: options.fromDate }
              : {}),
            ...(options?.toDate !== undefined ? { lte: options.toDate } : {}),
          },
        }
      : {}),
  };

  const [events, total] = await Promise.all([
    db.auditEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
    }),
    db.auditEvent.count({ where }),
  ]);

  return { events, total };
}

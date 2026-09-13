/**
 * PRIVATE — do not import from outside this module.
 * Athlete portal queries are scoped to the athlete's own records ONLY.
 * Every query MUST include organizationId in the WHERE clause.
 */
import type { Prisma } from "@prisma/client";
import { db, withOrgScope } from "@/lib/database";
import { writeClient } from "@/lib/database/writes";

const SELECT_TASK = {
  id: true,
  organizationId: true,
  athleteId: true,
  dealId: true,
  packetId: true,
  type: true,
  status: true,
  title: true,
  description: true,
  checklistCode: true,
  requestedDocumentLabel: true,
  requiresApproval: true,
  dueDate: true,
  createdByUserId: true,
  completedAt: true,
  rejectedAt: true,
  rejectionReason: true,
  createdAt: true,
  updatedAt: true,
  documents: {
    select: {
      id: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" as const },
  },
} as const;

export async function findPortalTask(id: string, organizationId: string) {
  return db.portalTask.findFirst({
    where: { id, ...withOrgScope(organizationId) },
    select: SELECT_TASK,
  });
}

export async function findPortalTasksByAthlete(athleteId: string, organizationId: string) {
  return db.portalTask.findMany({
    where: { athleteId, ...withOrgScope(organizationId) },
    select: SELECT_TASK,
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });
}

export async function findPendingTasksForAthlete(athleteId: string, organizationId: string) {
  return db.portalTask.findMany({
    where: { athleteId, organizationId, status: "PENDING" },
    select: SELECT_TASK,
    orderBy: { createdAt: "desc" },
  });
}

export async function findPortalTasksByDeal(dealId: string, organizationId: string) {
  return db.portalTask.findMany({
    where: { dealId, ...withOrgScope(organizationId) },
    select: SELECT_TASK,
    orderBy: { createdAt: "desc" },
  });
}

export async function insertPortalTask(data: {
  organizationId: string;
  athleteId: string;
  dealId: string;
  packetId?: string | null;
  type: "MISSING_EVIDENCE" | "APPROVAL_REQUIRED";
  title: string;
  description?: string | null;
  checklistCode?: string | null;
  requestedDocumentLabel?: string | null;
  requiresApproval?: boolean;
  dueDate?: Date | null;
  createdByUserId: string;
}, tx?: Prisma.TransactionClient) {
  return writeClient(tx).portalTask.create({
    data: {
      organizationId: data.organizationId,
      athleteId: data.athleteId,
      dealId: data.dealId,
      packetId: data.packetId ?? null,
      type: data.type,
      status: "PENDING",
      title: data.title,
      description: data.description ?? null,
      checklistCode: data.checklistCode ?? null,
      requestedDocumentLabel: data.requestedDocumentLabel ?? null,
      requiresApproval: data.requiresApproval ?? false,
      dueDate: data.dueDate ?? null,
      createdByUserId: data.createdByUserId,
    },
    select: SELECT_TASK,
  });
}

export async function updatePortalTaskComplete(
  id: string,
  organizationId: string,
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).portalTask.update({
    where: { id, organizationId },
    data: { status: "COMPLETE", completedAt: new Date() },
    select: SELECT_TASK,
  });
}

export async function updatePortalTaskRejected(
  id: string,
  organizationId: string,
  rejectionReason: string,
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).portalTask.update({
    where: { id, organizationId },
    data: { status: "REJECTED", rejectedAt: new Date(), rejectionReason },
    select: SELECT_TASK,
  });
}

export async function countPendingTasksByAthlete(
  athleteId: string,
  organizationId: string,
): Promise<number> {
  return db.portalTask.count({
    where: { athleteId, organizationId, status: "PENDING" },
  });
}

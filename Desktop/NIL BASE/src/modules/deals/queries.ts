/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include organizationId in the WHERE clause.
 */
import type { Prisma } from "@prisma/client";
import { db, withOrgScope } from "@/lib/database";
import { writeClient } from "@/lib/database/writes";
import type {
  DealStatus,
  DealCategory,
  DealSourceTag,
  CompensationStructure,
} from "@prisma/client";

// ─── Deal reads ───────────────────────────────────────────────────────────────

export async function findDealsByAthlete(organizationId: string, athleteId: string) {
  return db.deal.findMany({
    where: { ...withOrgScope(organizationId), athleteId },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      title: true,
      category: true,
      status: true,
      sourceTag: true,
      counterpartyName: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function findDealById(id: string, organizationId: string) {
  return db.deal.findFirst({
    where: { id, ...withOrgScope(organizationId) },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      title: true,
      category: true,
      status: true,
      sourceTag: true,
      counterpartyName: true,
      counterpartyType: true,
      compensationValue: true,
      compensationStructure: true,
      startDate: true,
      endDate: true,
      dueDate: true,
      assignedReviewerId: true,
      createdById: true,
      createdAt: true,
      updatedAt: true,
      parties: {
        select: {
          id: true,
          name: true,
          role: true,
          email: true,
          phone: true,
          notes: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      deliverables: {
        select: {
          id: true,
          title: true,
          dueDate: true,
          completionState: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      documents: {
        select: {
          id: true,
          filename: true,
          mimeType: true,
          sizeBytes: true,
          storageKey: true,
          extractionStatus: true,
          uploadedById: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

// ─── Deal writes ──────────────────────────────────────────────────────────────

export async function insertDeal(data: {
  organizationId: string;
  athleteId: string;
  title: string;
  category: string;
  status: string;
  sourceTag: string;
  counterpartyName?: string | null;
  counterpartyType?: string | null;
  compensationValue?: number | null;
  compensationStructure?: string | null;
  startDate?: Date | null;
  endDate?: Date | null;
  dueDate?: Date | null;
  createdById: string;
}, tx?: Prisma.TransactionClient) {
  return writeClient(tx).deal.create({
    data: {
      organizationId: data.organizationId,
      athleteId: data.athleteId,
      title: data.title,
      category: data.category as DealCategory,
      status: data.status as DealStatus,
      sourceTag: data.sourceTag as DealSourceTag,
      counterpartyName: data.counterpartyName ?? null,
      counterpartyType: data.counterpartyType ?? null,
      compensationValue: data.compensationValue ?? null,
      compensationStructure: data.compensationStructure
        ? (data.compensationStructure as CompensationStructure)
        : null,
      startDate: data.startDate ?? null,
      endDate: data.endDate ?? null,
      dueDate: data.dueDate ?? null,
      createdById: data.createdById,
    },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      title: true,
      category: true,
      status: true,
      sourceTag: true,
      counterpartyName: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

type DealUpdateData = {
  title?: string;
  category?: string;
  counterpartyName?: string | null;
  counterpartyType?: string | null;
  compensationValue?: number | null;
  compensationStructure?: string | null;
  startDate?: Date | null;
  endDate?: Date | null;
  dueDate?: Date | null;
  sourceTag?: string;
  assignedReviewerId?: string | null;
  status?: string;
};

export async function updateDealRecord(
  id: string,
  organizationId: string,
  data: DealUpdateData,
  tx?: Prisma.TransactionClient,
) {
  // Build update payload — only include fields that are explicitly defined.
  const update: Record<string, unknown> = {
    organizationId,
  };
  if (data.title !== undefined) update.title = data.title;
  if (data.category !== undefined) update.category = data.category as DealCategory;
  if (data.counterpartyName !== undefined) update.counterpartyName = data.counterpartyName;
  if (data.counterpartyType !== undefined) update.counterpartyType = data.counterpartyType;
  if (data.compensationValue !== undefined) update.compensationValue = data.compensationValue;
  if (data.compensationStructure !== undefined) {
    update.compensationStructure = data.compensationStructure
      ? (data.compensationStructure as CompensationStructure)
      : null;
  }
  if (data.startDate !== undefined) update.startDate = data.startDate;
  if (data.endDate !== undefined) update.endDate = data.endDate;
  if (data.dueDate !== undefined) update.dueDate = data.dueDate;
  if (data.sourceTag !== undefined) update.sourceTag = data.sourceTag as DealSourceTag;
  if (data.assignedReviewerId !== undefined) update.assignedReviewerId = data.assignedReviewerId;
  if (data.status !== undefined) update.status = data.status as DealStatus;

  return writeClient(tx).deal.update({
    where: { id },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: update as any,
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      title: true,
      category: true,
      status: true,
      sourceTag: true,
      counterpartyName: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

// ─── DealRevision ─────────────────────────────────────────────────────────────

export async function getNextRevisionNumber(
  dealId: string,
  organizationId: string,
  tx?: Prisma.TransactionClient,
): Promise<number> {
  const latest = await writeClient(tx).dealRevision.findFirst({
    where: { dealId, ...withOrgScope(organizationId) },
    orderBy: { revisionNumber: "desc" },
    select: { revisionNumber: true },
  });
  return (latest?.revisionNumber ?? 0) + 1;
}

export async function insertDealRevision(data: {
  organizationId: string;
  dealId: string;
  revisionNumber: number;
  snapshotJson: Record<string, unknown>;
  changedById: string;
  changeNote?: string | null;
}, tx?: Prisma.TransactionClient) {
  return writeClient(tx).dealRevision.create({
    data: {
      organizationId: data.organizationId,
      dealId: data.dealId,
      revisionNumber: data.revisionNumber,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      snapshotJson: data.snapshotJson as any,
      changedById: data.changedById,
      changeNote: data.changeNote ?? null,
    },
    select: {
      id: true,
      revisionNumber: true,
      snapshotJson: true,
      changedById: true,
      changeNote: true,
      createdAt: true,
    },
  });
}

export async function findDealRevisions(dealId: string, organizationId: string) {
  return db.dealRevision.findMany({
    where: { dealId, ...withOrgScope(organizationId) },
    select: {
      id: true,
      revisionNumber: true,
      snapshotJson: true,
      changedById: true,
      changeNote: true,
      createdAt: true,
    },
    orderBy: { revisionNumber: "desc" },
  });
}

// ─── DealParty ────────────────────────────────────────────────────────────────

export async function insertDealParty(data: {
  organizationId: string;
  dealId: string;
  name: string;
  role: string;
  email?: string | null;
  phone?: string | null;
  notes?: string | null;
}, tx?: Prisma.TransactionClient) {
  return writeClient(tx).dealParty.create({
    data: {
      organizationId: data.organizationId,
      dealId: data.dealId,
      name: data.name,
      role: data.role,
      email: data.email ?? null,
      phone: data.phone ?? null,
      notes: data.notes ?? null,
    },
    select: {
      id: true,
      name: true,
      role: true,
      email: true,
      phone: true,
      notes: true,
      createdAt: true,
    },
  });
}

// ─── Deliverable ──────────────────────────────────────────────────────────────

export async function insertDeliverable(data: {
  organizationId: string;
  dealId: string;
  title: string;
  dueDate?: Date | null;
}, tx?: Prisma.TransactionClient) {
  return writeClient(tx).deliverable.create({
    data: {
      organizationId: data.organizationId,
      dealId: data.dealId,
      title: data.title,
      dueDate: data.dueDate ?? null,
      completionState: "PENDING",
    },
    select: {
      id: true,
      title: true,
      dueDate: true,
      completionState: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findDeliverableById(id: string, organizationId: string) {
  return db.deliverable.findFirst({
    where: { id, ...withOrgScope(organizationId) },
    select: {
      id: true,
      dealId: true,
      title: true,
      dueDate: true,
      completionState: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateDeliverableRecord(
  id: string,
  organizationId: string,
  data: {
    title?: string;
    dueDate?: Date | null;
    completionState?: string;
  },
  tx?: Prisma.TransactionClient,
) {
  const update: Record<string, unknown> = { organizationId };
  if (data.title !== undefined) update.title = data.title;
  if (data.dueDate !== undefined) update.dueDate = data.dueDate;
  if (data.completionState !== undefined) update.completionState = data.completionState;

  return writeClient(tx).deliverable.update({
    where: { id },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: update as any,
    select: {
      id: true,
      title: true,
      dueDate: true,
      completionState: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

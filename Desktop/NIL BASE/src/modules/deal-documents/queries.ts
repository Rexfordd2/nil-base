/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include organizationId in the WHERE clause.
 */
import type { Prisma } from "@prisma/client";
import { db, withOrgScope } from "@/lib/database";
import { writeClient } from "@/lib/database/writes";

// ─── Document reads ───────────────────────────────────────────────────────────

export async function findDocumentById(id: string, organizationId: string) {
  return db.document.findFirst({
    where: { id, ...withOrgScope(organizationId) },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      dealId: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
      extractionStatus: true,
      uploadedById: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findDocumentsByDeal(organizationId: string, dealId: string) {
  return db.document.findMany({
    where: { ...withOrgScope(organizationId), dealId },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      dealId: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
      extractionStatus: true,
      uploadedById: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function findDocumentsByAthlete(organizationId: string, athleteId: string) {
  return db.document.findMany({
    where: { ...withOrgScope(organizationId), athleteId },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      dealId: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
      extractionStatus: true,
      uploadedById: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

// ─── Deal existence check (used to verify deal ownership before linking) ──────

/**
 * Returns the deal row if it exists in the given org; null otherwise.
 * Used by attachDocumentToDeal to verify the target deal is org-owned before
 * updating the document's dealId.
 */
export async function findDealByIdScoped(id: string, organizationId: string) {
  return db.deal.findFirst({
    where: { id, ...withOrgScope(organizationId) },
    select: { id: true, organizationId: true },
  });
}

// ─── Document writes ──────────────────────────────────────────────────────────

export async function insertDocument(data: {
  organizationId: string;
  athleteId?: string | null;
  dealId?: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  uploadedById: string;
}) {
  return db.document.create({
    data: {
      organizationId: data.organizationId,
      athleteId: data.athleteId ?? null,
      dealId: data.dealId ?? null,
      filename: data.filename,
      mimeType: data.mimeType,
      sizeBytes: data.sizeBytes,
      storageKey: data.storageKey,
      extractionStatus: "PENDING",
      uploadedById: data.uploadedById,
    },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      dealId: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
      extractionStatus: true,
      uploadedById: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateDocumentExtractionStatus(
  documentId: string,
  organizationId: string,
  status: "PENDING" | "PROCESSING" | "DONE" | "FAILED",
): Promise<void> {
  await db.document.updateMany({
    where: { id: documentId, organizationId },
    data: { extractionStatus: status as never },
  });
}

export async function linkDocumentToDeal(
  documentId: string,
  dealId: string,
  organizationId: string,
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).document.update({
    where: { id: documentId },
    data: {
      ...withOrgScope(organizationId),
      dealId,
    },
    select: {
      id: true,
      organizationId: true,
      athleteId: true,
      dealId: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
      extractionStatus: true,
      uploadedById: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

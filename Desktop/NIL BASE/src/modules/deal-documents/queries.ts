/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include organizationId in the WHERE clause.
 */
import { db, withOrgScope } from "@/lib/database";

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

export async function linkDocumentToDeal(
  documentId: string,
  dealId: string,
  organizationId: string,
) {
  return db.document.update({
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

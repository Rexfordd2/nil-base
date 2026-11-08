/**
 * deal-documents — public service functions.
 *
 * Handles document metadata creation, upload URL generation, download URL
 * generation, and document linkage to deals and athletes.
 *
 * Storage operations call the storage adapter (src/lib/storage), which
 * throws ServiceError if S3 is not configured. Callers should handle
 * ServiceError gracefully — document metadata can be recorded without
 * a successful upload when the storage layer is unavailable.
 */
import { requireOrgAccess } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { appendTransactionalAudit } from "@/modules/audit/transactional";
import { db } from "@/lib/database";
import { buildStorageKey, generateUploadUrl, generateDownloadUrl } from "@/lib/storage";
import { JOB_NAMES, insertOutboxEvent, scheduleOutboxDispatch, OUTBOX_EVENT_KEYS } from "@/lib/jobs";
import {
  findDocumentById,
  findDocumentsByDeal,
  findDocumentsByAthlete,
  findDealByIdScoped,
  linkDocumentToDeal,
} from "./queries";
import { requestUploadUrlSchema, linkDocumentSchema } from "./validators";
import type { CreateDocumentInput, DocumentRecord, UploadUrlResult } from "./types";

const STALE_PENDING_UPLOAD_MS = 15 * 60 * 1000;

/**
 * Deletes the caller's own pending rows that outlived the upload deadline.
 * A second call is a no-op. Confirmed documents are left in place.
 */
async function expireStalePendingUploads(orgId: string, userId: string): Promise<void> {
  const cutoff = new Date(Date.now() - STALE_PENDING_UPLOAD_MS);
  const stale = await db.document.findMany({
    where: {
      organizationId: orgId,
      uploadedById: userId,
      extractionStatus: "PENDING",
      createdAt: { lt: cutoff },
    },
    select: { id: true, filename: true, dealId: true },
  });
  if (stale.length === 0) return;

  await db.$transaction(async (tx) => {
    for (const doc of stale) {
      const removed = await tx.document.deleteMany({
        where: {
          id: doc.id,
          organizationId: orgId,
          extractionStatus: "PENDING",
          uploadedById: userId,
        },
      });
      if (removed.count === 0) continue;
      await appendTransactionalAudit(tx, {
        orgId,
        actor: { kind: "human", userId },
        entityType: "Document",
        entityId: doc.id,
        action: "document.upload.abandoned",
        after: { filename: doc.filename, dealId: doc.dealId, reason: "expired" },
      });
    }
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toDocumentRecord(row: {
  id: string;
  organizationId: string;
  athleteId: string | null;
  dealId: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  extractionStatus: string;
  uploadedById: string;
  createdAt: Date;
}): DocumentRecord {
  return {
    id: row.id,
    orgId: row.organizationId,
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    storageKey: row.storageKey,
    athleteId: row.athleteId,
    dealId: row.dealId,
    extractionStatus: row.extractionStatus as DocumentRecord["extractionStatus"],
    uploadedById: row.uploadedById,
    createdAt: row.createdAt,
  };
}

// ─── requestUploadUrl ─────────────────────────────────────────────────────────

export async function requestUploadUrl(input: CreateDocumentInput): Promise<UploadUrlResult> {
  const ctx = await requireOrgAccess(input.orgId, "document:upload");

  const parsed = requestUploadUrlSchema.safeParse({
    filename: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    linkedEntityType: input.dealId ? "DEAL" : "ATHLETE",
    linkedEntityId: input.dealId ?? input.athleteId ?? "",
    athleteId: input.athleteId ?? undefined,
    dealId: input.dealId ?? undefined,
  });

  if (!parsed.success) {
    throw new ValidationError(
      "Invalid document data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  await expireStalePendingUploads(input.orgId, ctx.user.userId);

  const entityType = input.dealId ? "deals" : "athletes";
  const entityId = (input.dealId ?? input.athleteId ?? ctx.user.userId) as string;
  const storageKey = buildStorageKey({
    orgId: input.orgId,
    entityType: entityType as "athletes" | "deals" | "packets" | "export-artifacts",
    entityId,
    filename: input.filename,
  });

  const { uploadUrl, expiresAt } = await generateUploadUrl({
    storageKey,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
  });

  const doc = await db.$transaction(async (tx) => {
    const created = await tx.document.create({
      data: {
        organizationId: input.orgId,
        athleteId: input.athleteId ?? null,
        dealId: input.dealId ?? null,
        filename: input.filename,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        storageKey,
        extractionStatus: "PENDING",
        uploadedById: ctx.user.userId,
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
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Document",
      entityId: created.id,
      action: "document.uploaded",
      after: {
        linkedEntityType: input.dealId ? "DEAL" : "ATHLETE",
        linkedEntityId: (input.dealId ?? input.athleteId) as string,
      },
    });
    return created;
  });

  return {
    documentId: doc.id,
    uploadUrl,
    storageKey,
    expiresAt,
  };
}

// ─── confirmUpload ────────────────────────────────────────────────────────────

export async function confirmUpload(
  documentId: string,
  orgId: string,
): Promise<DocumentRecord> {
  const ctx = await requireOrgAccess(orgId, "document:upload");

  const doc = await findDocumentById(documentId, orgId);
  if (!doc) throw new NotFoundError("Document", documentId);

  if (!doc.dealId) {
    return toDocumentRecord(doc);
  }

  const confirmed = await db.$transaction(async (tx) => {
    await tx.document.updateMany({
      where: { id: documentId, organizationId: orgId },
      data: { extractionStatus: "PROCESSING" },
    });
    await insertOutboxEvent(tx, {
      organizationId: orgId,
      eventKey: OUTBOX_EVENT_KEYS.documentExtract(documentId),
      jobName: JOB_NAMES.DOCUMENT_EXTRACT,
      payload: {
        documentId,
        dealId: doc.dealId as string,
        orgId,
      },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Document",
      entityId: documentId,
      action: "document.extract.queued",
      after: { dealId: doc.dealId, extractionStatus: "PROCESSING" },
    });
    const updated = await tx.document.findFirst({
      where: { id: documentId, organizationId: orgId },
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
    });
    return updated;
  });

  scheduleOutboxDispatch();
  return toDocumentRecord(confirmed ?? { ...doc, extractionStatus: "PROCESSING" });
}

/**
 * Removes a document row when the signed upload never landed.
 * Only the uploader can abandon their own still-pending row.
 */
export async function abandonPendingUpload(documentId: string, orgId: string): Promise<void> {
  const ctx = await requireOrgAccess(orgId, "document:upload");
  const doc = await findDocumentById(documentId, orgId);
  if (!doc || doc.extractionStatus !== "PENDING" || doc.uploadedById !== ctx.user.userId) {
    return;
  }

  await db.$transaction(async (tx) => {
    const removed = await tx.document.deleteMany({
      where: {
        id: documentId,
        organizationId: orgId,
        extractionStatus: "PENDING",
        uploadedById: ctx.user.userId,
      },
    });
    if (removed.count === 0) return;
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Document",
      entityId: documentId,
      action: "document.upload.abandoned",
      after: { filename: doc.filename, dealId: doc.dealId },
    });
  });
}

// ─── getDownloadUrl ───────────────────────────────────────────────────────────

export async function getDownloadUrl(documentId: string, orgId: string): Promise<string> {
  await requireOrgAccess(orgId, "deal:read");

  const doc = await findDocumentById(documentId, orgId);
  if (!doc) throw new NotFoundError("Document", documentId);

  return generateDownloadUrl(doc.storageKey);
}

// ─── attachDocumentToDeal ─────────────────────────────────────────────────────

export async function attachDocumentToDeal(
  orgId: string,
  documentId: string,
  dealId: string,
): Promise<DocumentRecord> {
  const ctx = await requireOrgAccess(orgId, "deal:update");

  const parsed = linkDocumentSchema.safeParse({ documentId, dealId });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid link data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const doc = await findDocumentById(documentId, orgId);
  if (!doc) throw new NotFoundError("Document", documentId);

  // Verify the target deal exists and belongs to this org before mutating.
  // Without this check a caller could link documents to another org's deal.
  const deal = await findDealByIdScoped(parsed.data.dealId, orgId);
  if (!deal) throw new NotFoundError("Deal", parsed.data.dealId);

  const linked = await db.$transaction(async (tx) => {
    const updated = await linkDocumentToDeal(documentId, dealId, orgId, tx);
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Document",
      entityId: documentId,
      action: "document.linked",
      after: { dealId, filename: updated.filename },
    });
    return updated;
  });

  return toDocumentRecord(linked);
}

// ─── listDocumentsForDeal ─────────────────────────────────────────────────────

export async function listDocumentsForDeal(
  orgId: string,
  dealId: string,
): Promise<DocumentRecord[]> {
  await requireOrgAccess(orgId, "deal:read");

  const rows = await findDocumentsByDeal(orgId, dealId);
  return rows.map(toDocumentRecord);
}

// ─── listDocumentsForAthlete ──────────────────────────────────────────────────

export async function listDocumentsForAthlete(
  orgId: string,
  athleteId: string,
): Promise<DocumentRecord[]> {
  await requireOrgAccess(orgId, "deal:read");

  const rows = await findDocumentsByAthlete(orgId, athleteId);
  return rows.map(toDocumentRecord);
}

// ─── listDocumentsForEntity (polymorphic, matches the existing stub API) ──────

export async function listDocumentsForEntity(
  linkedEntityType: string,
  linkedEntityId: string,
  orgId: string,
): Promise<DocumentRecord[]> {
  if (linkedEntityType === "DEAL") {
    return listDocumentsForDeal(orgId, linkedEntityId);
  }
  if (linkedEntityType === "ATHLETE") {
    return listDocumentsForAthlete(orgId, linkedEntityId);
  }
  throw new ValidationError(`Unsupported entity type: ${linkedEntityType}`);
}

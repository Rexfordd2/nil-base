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
import { auditFileUpload, createAuditEvent } from "@/modules/audit";
import { buildStorageKey, generateUploadUrl, generateDownloadUrl } from "@/lib/storage";
import { enqueueJob, JOB_NAMES } from "@/lib/jobs";
import {
  insertDocument,
  findDocumentById,
  findDocumentsByDeal,
  findDocumentsByAthlete,
  findDealByIdScoped,
  linkDocumentToDeal,
  updateDocumentExtractionStatus,
} from "./queries";
import { requestUploadUrlSchema, linkDocumentSchema } from "./validators";
import type { CreateDocumentInput, DocumentRecord, UploadUrlResult } from "./types";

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

  const doc = await insertDocument({
    organizationId: input.orgId,
    athleteId: input.athleteId ?? null,
    dealId: input.dealId ?? null,
    filename: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    storageKey,
    uploadedById: ctx.user.userId,
  });

  await auditFileUpload({
    orgId: input.orgId,
    actorUserId: ctx.user.userId,
    documentId: doc.id,
    linkedEntityType: input.dealId ? "DEAL" : "ATHLETE",
    linkedEntityId: (input.dealId ?? input.athleteId) as string,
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
  await requireOrgAccess(orgId, "document:upload");

  const doc = await findDocumentById(documentId, orgId);
  if (!doc) throw new NotFoundError("Document", documentId);

  // Enqueue AI extraction when the document is attached to a deal.
  // Failures are non-blocking: the upload is confirmed regardless and the
  // document status remains PENDING so it can be retried.
  if (doc.dealId) {
    try {
      await updateDocumentExtractionStatus(documentId, orgId, "PROCESSING");
      await enqueueJob(JOB_NAMES.DOCUMENT_EXTRACT, {
        documentId,
        dealId: doc.dealId,
        orgId,
      });
    } catch (enqueueErr) {
      console.error("[deal-documents] failed to enqueue extraction job", {
        documentId,
        error: String(enqueueErr),
      });
      // Reset to PENDING so operator knows extraction hasn't run.
      await updateDocumentExtractionStatus(documentId, orgId, "PENDING").catch(
        (resetErr: unknown) => {
          console.error("[deal-documents] failed to reset extraction status to PENDING", {
            documentId,
            error: String(resetErr),
          });
        },
      );
    }
  }

  return toDocumentRecord(doc);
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

  const linked = await linkDocumentToDeal(documentId, dealId, orgId);

  await createAuditEvent({
    orgId,
    actorUserId: ctx.user.userId,
    entityType: "Document",
    entityId: documentId,
    action: "document.linked",
    after: { dealId, filename: linked.filename },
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

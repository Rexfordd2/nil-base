"use server";

/**
 * deal-documents — server actions.
 */
import { ValidationError, ForbiddenError, NotFoundError, ServiceError } from "@/lib/errors";
import { logger } from "@/lib/observability";
import type { ActionResult } from "@/modules/athletes/actions";
import {
  requestUploadUrl,
  confirmUpload,
  abandonPendingUpload,
  attachDocumentToDeal,
  listDocumentsForDeal,
  getDownloadUrl,
} from "./service";
import type { DocumentRecord, UploadUrlResult } from "./types";

function handleError<T>(err: unknown, context: string): ActionResult<T> {
  if (err instanceof ValidationError) {
    const firstFieldError = Object.values(err.fieldErrors ?? {}).flat()[0];
    const result: ActionResult<T> = { error: firstFieldError ?? err.message };
    if (err.fieldErrors !== undefined) result.fieldErrors = err.fieldErrors;
    return result;
  }
  if (err instanceof ForbiddenError) return { error: err.message };
  if (err instanceof NotFoundError) return { error: err.message };
  if (err instanceof ServiceError) return { error: err.message };
  logger.error(`deal-documents.${context}: unexpected error`, {
    err: err instanceof Error ? err.message : String(err),
  });
  return { error: "An unexpected error occurred. Please try again." };
}

export async function requestUploadUrlAction(
  orgId: string,
  formData: FormData,
): Promise<ActionResult<UploadUrlResult>> {
  try {
    const filename = (formData.get("filename") as string | null)?.trim() ?? "";
    const mimeType = (formData.get("mimeType") as string | null)?.trim() ?? "";
    const sizeBytes = Number(formData.get("sizeBytes") ?? 0);
    const athleteId = (formData.get("athleteId") as string | null)?.trim() || null;
    const dealId = (formData.get("dealId") as string | null)?.trim() || null;

    const result = await requestUploadUrl({
      orgId,
      filename,
      mimeType,
      sizeBytes,
      uploadedByUserId: "",
      athleteId,
      dealId,
    });
    return {
      data: {
        documentId: result.documentId,
        uploadUrl: result.uploadUrl,
        expiresAt: result.expiresAt,
        storageKey: "",
      },
    };
  } catch (err) {
    return handleError<UploadUrlResult>(err, "requestUploadUrlAction");
  }
}

export async function abandonPendingUploadAction(
  orgId: string,
  documentId: string,
): Promise<ActionResult<{ abandoned: true }>> {
  try {
    await abandonPendingUpload(documentId, orgId);
    return { data: { abandoned: true } };
  } catch (err) {
    return handleError<{ abandoned: true }>(err, "abandonPendingUploadAction");
  }
}

export async function confirmUploadAction(
  orgId: string,
  documentId: string,
): Promise<ActionResult<DocumentRecord>> {
  try {
    const doc = await confirmUpload(documentId, orgId);
    return { data: { ...doc, storageKey: "" } };
  } catch (err) {
    return handleError<DocumentRecord>(err, "confirmUploadAction");
  }
}

export async function attachDocumentToDealAction(
  orgId: string,
  documentId: string,
  dealId: string,
): Promise<ActionResult<DocumentRecord>> {
  try {
    const doc = await attachDocumentToDeal(orgId, documentId, dealId);
    return { data: doc };
  } catch (err) {
    return handleError<DocumentRecord>(err, "attachDocumentToDealAction");
  }
}

export async function listDealDocumentsAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<DocumentRecord[]>> {
  try {
    const docs = await listDocumentsForDeal(orgId, dealId);
    return { data: docs };
  } catch (err) {
    return handleError<DocumentRecord[]>(err, "listDealDocumentsAction");
  }
}

export async function getDownloadUrlAction(
  orgId: string,
  documentId: string,
): Promise<ActionResult<{ url: string }>> {
  try {
    const url = await getDownloadUrl(documentId, orgId);
    return { data: { url } };
  } catch (err) {
    return handleError<{ url: string }>(err, "getDownloadUrlAction");
  }
}
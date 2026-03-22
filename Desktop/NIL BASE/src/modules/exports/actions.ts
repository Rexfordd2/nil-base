"use server";

/**
 * exports — server actions.
 * All actions validate input, call the service, and return a typed ActionResult.
 */
import { ValidationError, ForbiddenError, NotFoundError, ServiceError } from "@/lib/errors";
import { logger } from "@/lib/observability";
import type { ActionResult } from "@/modules/athletes/actions";
import {
  generatePacketExport,
  generateAuditCsvExport,
  listPacketExports,
  listDealExports,
  getPacketExportById,
  getExportDownloadUrl,
} from "./service";
import type { ExportArtifactRecord } from "./types";

function handleError<T>(err: unknown, context: string): ActionResult<T> {
  if (err instanceof ValidationError) {
    const result: ActionResult<T> = { error: err.message };
    if (err.fieldErrors !== undefined) result.fieldErrors = err.fieldErrors;
    return result;
  }
  if (err instanceof ForbiddenError) return { error: err.message };
  if (err instanceof NotFoundError) return { error: err.message };
  if (err instanceof ServiceError) return { error: err.message };
  logger.error(`exports.${context}: unexpected error`, {
    err: err instanceof Error ? err.message : String(err),
  });
  return { error: "An unexpected error occurred. Please try again." };
}

export async function generatePacketExportAction(
  orgId: string,
  packetId: string,
  dealId: string,
  athleteId?: string,
): Promise<ActionResult<ExportArtifactRecord>> {
  try {
    const result = await generatePacketExport({
      orgId,
      packetId,
      dealId,
      ...(athleteId ? { athleteId } : {}),
    });
    return { data: result };
  } catch (err) {
    return handleError<ExportArtifactRecord>(err, "generatePacketExportAction");
  }
}

export async function generateAuditCsvExportAction(
  orgId: string,
  dealId?: string,
): Promise<ActionResult<ExportArtifactRecord>> {
  try {
    const result = await generateAuditCsvExport({
      orgId,
      ...(dealId ? { dealId } : {}),
    });
    return { data: result };
  } catch (err) {
    return handleError<ExportArtifactRecord>(err, "generateAuditCsvExportAction");
  }
}

export async function listPacketExportsAction(
  orgId: string,
  packetId: string,
): Promise<ActionResult<ExportArtifactRecord[]>> {
  try {
    const result = await listPacketExports(orgId, packetId);
    return { data: result };
  } catch (err) {
    return handleError<ExportArtifactRecord[]>(err, "listPacketExportsAction");
  }
}

export async function listDealExportsAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<ExportArtifactRecord[]>> {
  try {
    const result = await listDealExports(orgId, dealId);
    return { data: result };
  } catch (err) {
    return handleError<ExportArtifactRecord[]>(err, "listDealExportsAction");
  }
}

export async function getExportDownloadUrlAction(
  orgId: string,
  exportId: string,
): Promise<ActionResult<{ url: string; artifact: ExportArtifactRecord }>> {
  try {
    const result = await getExportDownloadUrl(orgId, exportId);
    return { data: result };
  } catch (err) {
    return handleError<{ url: string; artifact: ExportArtifactRecord }>(
      err,
      "getExportDownloadUrlAction",
    );
  }
}

export async function getPacketExportByIdAction(
  orgId: string,
  exportId: string,
): Promise<ActionResult<ExportArtifactRecord>> {
  try {
    const result = await getPacketExportById(orgId, exportId);
    return { data: result };
  } catch (err) {
    return handleError<ExportArtifactRecord>(err, "getPacketExportByIdAction");
  }
}

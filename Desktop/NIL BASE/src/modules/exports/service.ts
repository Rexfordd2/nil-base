/**
 * exports — public service functions.
 *
 * Exports are deterministic: the metadata snapshot is built from canonical
 * Packet/Deal/AuditEvent records at the moment of the request. No fake ready
 * states — PDF artifacts are honestly marked QUEUED (pending worker) or FAILED.
 * AUDIT_CSV artifacts are generated synchronously and stored immediately.
 *
 * All functions:
 * - Call requireOrgAccess before any data access.
 * - Include organizationId in every query via the query layer.
 * - Emit audit events for every lifecycle state change.
 */
import { requireOrgAccess } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { appendTransactionalAudit, writeStrictAudit } from "@/modules/audit/transactional";
import { buildStorageKey, generateDownloadUrl as storageDownloadUrl, uploadArtifact } from "@/lib/storage";
import { createTimelineEvent } from "@/modules/timeline";
import { emitWorkflowNotification, NOTIFICATION_TYPES } from "@/modules/notifications";
import { listAuditEvents } from "@/modules/audit";
import {
  insertExportArtifact,
  findExportArtifactById,
  findExportArtifactsByPacket,
  findExportArtifactsByDeal,
  updateExportArtifactReady,
  updateExportArtifactFailed,
} from "./queries";
import { getExportSchema, listExportsSchema } from "./validators";
import type { ExportArtifactRecord, ExportArtifactSummary, RequestExportInput } from "./types";
import { db, withOrgScope } from "@/lib/database";
import { randomUUID } from "crypto";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toRecord(row: Awaited<ReturnType<typeof findExportArtifactById>>): ExportArtifactRecord {
  if (!row) throw new NotFoundError("ExportArtifact", "");
  return {
    id: row.id,
    orgId: row.organizationId,
    type: row.type as ExportArtifactRecord["type"],
    status: row.status as ExportArtifactRecord["status"],
    packetId: row.packetId,
    dealId: row.dealId,
    athleteId: row.athleteId,
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    filename: row.filename,
    metadataJson: row.metadataJson as Record<string, unknown> | null,
    failureReason: row.failureReason,
    requestedByUserId: row.requestedByUserId,
    completedAt: row.completedAt,
    failedAt: row.failedAt,
    createdAt: row.createdAt,
  };
}

/** Builds a deterministic metadata snapshot from a packet and its linked deal. */
async function buildPacketExportMetadata(
  packetId: string,
  orgId: string,
): Promise<Record<string, unknown>> {
  const packet = await db.packet.findFirst({
    where: { id: packetId, ...withOrgScope(orgId) },
    select: {
      id: true,
      version: true,
      dealId: true,
      organizationId: true,
      summaryJson: true,
      evidenceChecklistJson: true,
      manifestJson: true,
      includedDocumentIds: true,
      dealRevisionNumber: true,
      generatedById: true,
      exportedAt: true,
      createdAt: true,
      deal: {
        select: {
          id: true,
          title: true,
          category: true,
          status: true,
          counterpartyName: true,
          compensationValue: true,
          compensationStructure: true,
          athleteId: true,
        },
      },
    },
  });

  if (!packet) throw new NotFoundError("Packet", packetId);

  return {
    exportedAt: new Date().toISOString(),
    packet: {
      id: packet.id,
      version: packet.version,
      dealRevisionNumber: packet.dealRevisionNumber,
      generatedAt: packet.createdAt.toISOString(),
      includedDocumentCount: Array.isArray(packet.includedDocumentIds)
        ? packet.includedDocumentIds.length
        : 0,
    },
    deal: {
      id: packet.deal.id,
      title: packet.deal.title,
      category: packet.deal.category,
      status: packet.deal.status,
      counterpartyName: packet.deal.counterpartyName,
      athleteId: packet.deal.athleteId,
    },
    summary: packet.summaryJson,
    evidenceChecklist: packet.evidenceChecklistJson,
    manifest: packet.manifestJson,
  };
}

/** Builds a CSV string from audit events for a given org (optionally filtered by dealId). */
function buildAuditCsv(
  events: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    actorUserId: string | null;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    createdAt: Date;
  }>,
): string {
  const header = "id,action,entityType,entityId,actorUserId,before,after,createdAt\n";
  const rows = events.map((e) => {
    const cols = [
      e.id,
      e.action,
      e.entityType,
      e.entityId,
      e.actorUserId ?? "",
      e.before ? JSON.stringify(e.before) : "",
      e.after ? JSON.stringify(e.after) : "",
      e.createdAt.toISOString(),
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
    return cols.join(",");
  });
  return header + rows.join("\n");
}

// ─── generatePacketExport ─────────────────────────────────────────────────────

/**
 * Creates a deterministic export artifact for a packet.
 *
 * PILOT BUILD NOTE: This produces a structured JSON data export, NOT a rendered PDF.
 * The file contains the packet metadata, deal summary, evidence checklist, and
 * AI-generated narrative fields in machine-readable form. A human-readable PDF
 * renderer is not yet implemented. Design partners receive a .json file.
 *
 * The artifact type is stored as PACKET_PDF in the enum (schema constraint),
 * but the MIME type and filename make the JSON nature explicit.
 *
 * Emits: packet.export.requested, packet.export.generated
 */
export async function generatePacketExport(input: {
  orgId: string;
  packetId: string;
  dealId: string;
  athleteId?: string;
}): Promise<ExportArtifactRecord> {
  const ctx = await requireOrgAccess(input.orgId, "packet:generate");

  const metadata = await buildPacketExportMetadata(input.packetId, input.orgId);
  const packetVersion = (metadata.packet as Record<string, unknown>).version ?? "1";

  const artifact = await db.$transaction(async (tx) => {
    const created = await insertExportArtifact(
      {
        organizationId: input.orgId,
        type: "PACKET_PDF",
        packetId: input.packetId,
        dealId: input.dealId,
        athleteId: input.athleteId ?? null,
        mimeType: "application/json",
        filename: `packet-data-export-v${packetVersion}-${input.packetId}.json`,
        metadataJson: metadata,
        requestedByUserId: ctx.user.userId,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "ExportArtifact",
      entityId: created.id,
      action: "packet.export.requested",
      after: {
        packetId: input.packetId,
        dealId: input.dealId,
        type: "PACKET_PDF",
      },
    });
    return created;
  });

  // Synchronously upload the metadata JSON as the export artifact.
  // This is the deterministic MVP path — no binary PDF yet, but a real artifact exists.
  const exportFilename = artifact.filename ?? `packet-data-export-${artifact.id}.json`;
  const storageKey = buildStorageKey({
    orgId: input.orgId,
    entityType: "export-artifacts",
    entityId: artifact.id,
    filename: exportFilename,
  });

  let finalRecord: ExportArtifactRecord;

  try {
    await uploadArtifact({
      storageKey,
      body: JSON.stringify(metadata, null, 2),
      mimeType: "application/json",
    });

    const updated = await db.$transaction(async (tx) => {
      const ready = await updateExportArtifactReady(
        artifact.id,
        input.orgId,
        {
          storageKey,
          mimeType: "application/json",
          filename: exportFilename,
        },
        tx,
      );
      await appendTransactionalAudit(tx, {
        orgId: input.orgId,
        actor: { kind: "human", userId: ctx.user.userId },
        entityType: "ExportArtifact",
        entityId: artifact.id,
        action: "packet.export.generated",
        after: {
          packetId: input.packetId,
          storageKey,
          status: "READY",
        },
      });
      return ready;
    });

    finalRecord = toRecord(updated);

    if (input.athleteId) {
      await createTimelineEvent({
        orgId: input.orgId,
        athleteId: input.athleteId,
        dealId: input.dealId,
        actorUserId: ctx.user.userId,
        eventType: "EXPORT_GENERATED",
        note: `Packet export generated (${artifact.filename ?? "export"})`,
        dedupeKey: `export.generated:${artifact.id}`,
      });
    }

    await emitWorkflowNotification({
      orgId: input.orgId,
      recipientUserId: ctx.user.userId,
      type: NOTIFICATION_TYPES.EXPORT_GENERATED,
      message: `Export ready: ${artifact.filename ?? "packet export"}`,
      linkedEntityType: "ExportArtifact",
      linkedEntityId: artifact.id,
      dedupeKey: `export.generated.notify:${artifact.id}`,
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    const failed = await db.$transaction(async (tx) => {
      const row = await updateExportArtifactFailed(artifact.id, input.orgId, reason, tx);
      await appendTransactionalAudit(tx, {
        orgId: input.orgId,
        actor: { kind: "human", userId: ctx.user.userId },
        entityType: "ExportArtifact",
        entityId: artifact.id,
        action: "packet.export.failed",
        after: { packetId: input.packetId, failureReason: reason },
      });
      return row;
    });
    finalRecord = toRecord(failed);

    await emitWorkflowNotification({
      orgId: input.orgId,
      recipientUserId: ctx.user.userId,
      type: NOTIFICATION_TYPES.EXPORT_FAILED,
      message: `Export failed: ${artifact.filename ?? "packet export"}. Reason: ${reason}`,
      linkedEntityType: "ExportArtifact",
      linkedEntityId: artifact.id,
      dedupeKey: `export.failed.notify:${artifact.id}`,
    });
  }

  return finalRecord;
}

// ─── generateAuditCsvExport ───────────────────────────────────────────────────

/**
 * Generates and stores an AUDIT_CSV export for the org (optionally filtered by dealId).
 * This is synchronous on the server — CSV is built from audit_events, uploaded to S3.
 * Emits: packet.export.requested, packet.export.generated / packet.export.failed
 */
export async function generateAuditCsvExport(input: {
  orgId: string;
  dealId?: string;
  fromDate?: Date;
  toDate?: Date;
}): Promise<ExportArtifactRecord> {
  const ctx = await requireOrgAccess(input.orgId, "audit:read");

  const artifact = await db.$transaction(async (tx) => {
    const created = await insertExportArtifact(
      {
        organizationId: input.orgId,
        type: "AUDIT_CSV",
        dealId: input.dealId ?? null,
        mimeType: "text/csv",
        filename: `audit-export-${new Date().toISOString().split("T")[0]}.csv`,
        requestedByUserId: ctx.user.userId,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "ExportArtifact",
      entityId: created.id,
      action: "packet.export.requested",
      after: { type: "AUDIT_CSV", dealId: input.dealId ?? null },
    });
    return created;
  });

  let finalRecord: ExportArtifactRecord;

  try {
    const { events } = await listAuditEvents({
      orgId: input.orgId,
      ...(input.dealId ? { entityId: input.dealId } : {}),
      ...(input.fromDate ? { fromDate: input.fromDate } : {}),
      ...(input.toDate ? { toDate: input.toDate } : {}),
      pageSize: 10000,
    });

    const csv = buildAuditCsv(events);

    const storageKey = buildStorageKey({
      orgId: input.orgId,
      entityType: "export-artifacts",
      entityId: artifact.id,
      filename: artifact.filename ?? `audit-${randomUUID()}.csv`,
    });

    await uploadArtifact({ storageKey, body: csv, mimeType: "text/csv" });

    const updated = await db.$transaction(async (tx) => {
      const ready = await updateExportArtifactReady(
        artifact.id,
        input.orgId,
        {
          storageKey,
          mimeType: "text/csv",
          filename: artifact.filename ?? `audit-${artifact.id}.csv`,
        },
        tx,
      );
      await appendTransactionalAudit(tx, {
        orgId: input.orgId,
        actor: { kind: "human", userId: ctx.user.userId },
        entityType: "ExportArtifact",
        entityId: artifact.id,
        action: "packet.export.generated",
        after: { type: "AUDIT_CSV", storageKey, status: "READY" },
      });
      return ready;
    });

    finalRecord = toRecord(updated);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    const failed = await db.$transaction(async (tx) => {
      const row = await updateExportArtifactFailed(artifact.id, input.orgId, reason, tx);
      await appendTransactionalAudit(tx, {
        orgId: input.orgId,
        actor: { kind: "human", userId: ctx.user.userId },
        entityType: "ExportArtifact",
        entityId: artifact.id,
        action: "packet.export.failed",
        after: { type: "AUDIT_CSV", failureReason: reason },
      });
      return row;
    });
    finalRecord = toRecord(failed);
  }

  return finalRecord;
}

// ─── listPacketExports ────────────────────────────────────────────────────────

export async function listPacketExports(
  orgId: string,
  packetId: string,
): Promise<ExportArtifactRecord[]> {
  await requireOrgAccess(orgId, "deal:read");

  const parsed = listExportsSchema.safeParse({ packetId });
  if (!parsed.success) {
    throw new ValidationError("Invalid packetId", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }

  const rows = await findExportArtifactsByPacket(packetId, orgId);
  return rows.map((r) => toRecord(r));
}

// ─── listDealExports ──────────────────────────────────────────────────────────

export async function listDealExports(
  orgId: string,
  dealId: string,
): Promise<ExportArtifactRecord[]> {
  await requireOrgAccess(orgId, "deal:read");

  const parsed = listExportsSchema.safeParse({ dealId });
  if (!parsed.success) {
    throw new ValidationError("Invalid dealId", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }

  const rows = await findExportArtifactsByDeal(dealId, orgId);
  return rows.map((r) => toRecord(r));
}

// ─── getPacketExportById ──────────────────────────────────────────────────────

export async function getPacketExportById(
  orgId: string,
  exportId: string,
): Promise<ExportArtifactRecord> {
  await requireOrgAccess(orgId, "deal:read");

  const parsed = getExportSchema.safeParse({ exportId });
  if (!parsed.success) {
    throw new ValidationError("Invalid exportId", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }

  const row = await findExportArtifactById(parsed.data.exportId, orgId);
  if (!row) throw new NotFoundError("ExportArtifact", parsed.data.exportId);

  return toRecord(row);
}

// ─── getExportDownloadUrl ─────────────────────────────────────────────────────

/**
 * Returns a short-lived signed URL for downloading a READY export artifact.
 * Emits: packet.export.downloaded
 */
export async function getExportDownloadUrl(
  orgId: string,
  exportId: string,
): Promise<{ url: string; artifact: ExportArtifactRecord }> {
  const ctx = await requireOrgAccess(orgId, "deal:read");

  // Reject malformed IDs before hitting the database.
  const exportIdParsed = getExportSchema.safeParse({ exportId });
  if (!exportIdParsed.success) {
    throw new ValidationError(
      "Invalid export ID",
      exportIdParsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const row = await findExportArtifactById(exportIdParsed.data.exportId, orgId);
  if (!row) throw new NotFoundError("ExportArtifact", exportId);

  if (row.status !== "READY" || !row.storageKey) {
    throw new ValidationError("Export artifact is not ready for download.");
  }

  const url = await storageDownloadUrl(row.storageKey);

  await writeStrictAudit({
    orgId,
    actor: { kind: "human", userId: ctx.user.userId },
    entityType: "ExportArtifact",
    entityId: exportId,
    action: "packet.export.downloaded",
    after: { type: row.type, packetId: row.packetId, dealId: row.dealId },
  });

  return { url, artifact: toRecord(row) };
}

// ─── Legacy compat ────────────────────────────────────────────────────────────

/** @deprecated Use generatePacketExport / generateAuditCsvExport instead. */
export async function requestExport(input: RequestExportInput): Promise<ExportArtifactSummary> {
  if (input.type === "AUDIT_CSV") {
    const dealId = input.dealId ?? input.linkedEntityId;
    const record = await generateAuditCsvExport({
      orgId: input.orgId,
      ...(dealId ? { dealId } : {}),
    });
    return { id: record.id, orgId: record.orgId, type: record.type, status: record.status, createdAt: record.createdAt, completedAt: record.completedAt };
  }
  if (input.type === "PACKET_PDF" && input.packetId && input.dealId) {
    const record = await generatePacketExport({
      orgId: input.orgId,
      packetId: input.packetId,
      dealId: input.dealId,
      ...(input.athleteId ? { athleteId: input.athleteId } : {}),
    });
    return { id: record.id, orgId: record.orgId, type: record.type, status: record.status, createdAt: record.createdAt, completedAt: record.completedAt };
  }
  throw new ValidationError("requestExport: packetId and dealId are required for PACKET_PDF exports.");
}

/** @deprecated Use getPacketExportById instead. */
export async function getExportStatus(
  artifactId: string,
  orgId: string,
): Promise<ExportArtifactSummary | null> {
  await requireOrgAccess(orgId, "deal:read");
  const row = await findExportArtifactById(artifactId, orgId);
  if (!row) return null;
  const record = toRecord(row);
  return { id: record.id, orgId: record.orgId, type: record.type, status: record.status, createdAt: record.createdAt, completedAt: record.completedAt };
}

/** @deprecated Use getExportDownloadUrl instead. */
export async function getArtifactDownloadUrl(
  artifactId: string,
  orgId: string,
): Promise<string> {
  const { url } = await getExportDownloadUrl(orgId, artifactId);
  return url;
}

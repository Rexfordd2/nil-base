/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include organizationId in the WHERE clause.
 */
import type { Prisma } from "@prisma/client";
import { db, withOrgScope } from "@/lib/database";
import { writeClient } from "@/lib/database/writes";

const SELECT_ARTIFACT = {
  id: true,
  organizationId: true,
  type: true,
  status: true,
  packetId: true,
  dealId: true,
  athleteId: true,
  storageKey: true,
  mimeType: true,
  filename: true,
  metadataJson: true,
  failureReason: true,
  requestedByUserId: true,
  completedAt: true,
  failedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function findExportArtifactById(id: string, organizationId: string) {
  return db.exportArtifact.findFirst({
    where: { id, ...withOrgScope(organizationId) },
    select: SELECT_ARTIFACT,
  });
}

export async function findExportArtifactsByPacket(packetId: string, organizationId: string) {
  return db.exportArtifact.findMany({
    where: { packetId, ...withOrgScope(organizationId) },
    select: SELECT_ARTIFACT,
    orderBy: { createdAt: "desc" },
  });
}

export async function findExportArtifactsByDeal(dealId: string, organizationId: string) {
  return db.exportArtifact.findMany({
    where: { dealId, ...withOrgScope(organizationId) },
    select: SELECT_ARTIFACT,
    orderBy: { createdAt: "desc" },
  });
}

export async function insertExportArtifact(data: {
  organizationId: string;
  type: "PACKET_PDF" | "AUDIT_CSV" | "RECORD_CSV";
  packetId?: string | null;
  dealId?: string | null;
  athleteId?: string | null;
  mimeType?: string | null;
  filename?: string | null;
  metadataJson?: Record<string, unknown> | null;
  requestedByUserId: string;
}, tx?: Prisma.TransactionClient) {
  return writeClient(tx).exportArtifact.create({
    data: {
      organizationId: data.organizationId,
      type: data.type,
      status: "QUEUED",
      packetId: data.packetId ?? null,
      dealId: data.dealId ?? null,
      athleteId: data.athleteId ?? null,
      mimeType: data.mimeType ?? null,
      filename: data.filename ?? null,
      ...(data.metadataJson != null ? { metadataJson: data.metadataJson as object } : {}),
      requestedByUserId: data.requestedByUserId,
    },
    select: SELECT_ARTIFACT,
  });
}

export async function updateExportArtifactReady(
  id: string,
  organizationId: string,
  data: { storageKey: string; mimeType: string; filename: string },
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).exportArtifact.update({
    where: { id, organizationId },
    data: {
      status: "READY",
      storageKey: data.storageKey,
      mimeType: data.mimeType,
      filename: data.filename,
      completedAt: new Date(),
    },
    select: SELECT_ARTIFACT,
  });
}

export async function updateExportArtifactFailed(
  id: string,
  organizationId: string,
  failureReason: string,
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).exportArtifact.update({
    where: { id, organizationId },
    data: {
      status: "FAILED",
      failureReason,
      failedAt: new Date(),
    },
    select: SELECT_ARTIFACT,
  });
}

export async function updateExportArtifactProcessing(id: string, organizationId: string) {
  return db.exportArtifact.update({
    where: { id, organizationId },
    data: { status: "PROCESSING" },
    select: SELECT_ARTIFACT,
  });
}

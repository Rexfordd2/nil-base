/**
 * packet-builder — Prisma query layer.
 * PRIVATE — do not import from outside this module.
 *
 * Every query against an org-owned table MUST include organizationId in the
 * WHERE clause. Cross-domain reads (deal, athlete, deliverables, documents,
 * risk issues) are also owned by this file to avoid circular imports.
 */
import type { Prisma } from "@prisma/client";
import { db, withOrgScope } from "@/lib/database";
import { writeClient } from "@/lib/database/writes";
import type { PacketSummaryJson, EvidenceChecklist, PacketManifest } from "./types";

// ─── Packet reads ─────────────────────────────────────────────────────────────

export async function findPacketById(id: string, organizationId: string) {
  return db.packet.findFirst({
    where: { id, ...withOrgScope(organizationId) },
    select: {
      id: true,
      organizationId: true,
      dealId: true,
      version: true,
      summary: true,
      summaryJson: true,
      summaryAiGenerated: true,
      evidenceChecklistJson: true,
      manifestJson: true,
      includedDocumentIds: true,
      dealRevisionNumber: true,
      generatedById: true,
      exportedAt: true,
      exportedByUserId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findLatestPacketForDeal(
  dealId: string,
  organizationId: string,
) {
  return db.packet.findFirst({
    where: { dealId, ...withOrgScope(organizationId) },
    orderBy: { version: "desc" },
    select: {
      id: true,
      organizationId: true,
      dealId: true,
      version: true,
      summary: true,
      summaryJson: true,
      summaryAiGenerated: true,
      evidenceChecklistJson: true,
      manifestJson: true,
      includedDocumentIds: true,
      dealRevisionNumber: true,
      generatedById: true,
      exportedAt: true,
      exportedByUserId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findPacketsByDeal(dealId: string, organizationId: string) {
  return db.packet.findMany({
    where: { dealId, ...withOrgScope(organizationId) },
    orderBy: { version: "desc" },
    select: {
      id: true,
      organizationId: true,
      dealId: true,
      version: true,
      summary: true,
      summaryJson: true,
      summaryAiGenerated: true,
      evidenceChecklistJson: true,
      manifestJson: true,
      includedDocumentIds: true,
      dealRevisionNumber: true,
      generatedById: true,
      exportedAt: true,
      exportedByUserId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function countPacketsForDeal(
  dealId: string,
  organizationId: string,
): Promise<number> {
  return db.packet.count({
    where: { dealId, ...withOrgScope(organizationId) },
  });
}

export async function getNextPacketVersion(
  dealId: string,
  organizationId: string,
): Promise<number> {
  const latest = await db.packet.findFirst({
    where: { dealId, ...withOrgScope(organizationId) },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  return (latest?.version ?? 0) + 1;
}

// ─── Packet writes ────────────────────────────────────────────────────────────

export async function insertPacket(data: {
  organizationId: string;
  dealId: string;
  version: number;
  summaryJson: PacketSummaryJson;
  evidenceChecklistJson: EvidenceChecklist;
  manifestJson: PacketManifest;
  includedDocumentIds: string[];
  dealRevisionNumber: number | null;
  generatedById: string;
}) {
  return db.packet.create({
    data: {
      organizationId: data.organizationId,
      dealId: data.dealId,
      version: data.version,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      summaryJson: data.summaryJson as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      evidenceChecklistJson: data.evidenceChecklistJson as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manifestJson: data.manifestJson as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      includedDocumentIds: data.includedDocumentIds as any,
      dealRevisionNumber: data.dealRevisionNumber,
      generatedById: data.generatedById,
    },
    select: {
      id: true,
      organizationId: true,
      dealId: true,
      version: true,
      summary: true,
      summaryJson: true,
      summaryAiGenerated: true,
      evidenceChecklistJson: true,
      manifestJson: true,
      includedDocumentIds: true,
      dealRevisionNumber: true,
      generatedById: true,
      exportedAt: true,
      exportedByUserId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updatePacketExported(
  id: string,
  organizationId: string,
  exportedByUserId: string,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  await writeClient(tx).packet.updateMany({
    where: { id, ...withOrgScope(organizationId) },
    data: {
      exportedAt: new Date(),
      exportedByUserId,
    },
  });
}

// ─── Cross-domain narrow reads (owned by packet-builder to avoid circular deps) ─

/** Narrow deal read including athlete, deliverables, documents, revisions. */
export async function findDealForPacket(dealId: string, organizationId: string) {
  return db.deal.findFirst({
    where: { id: dealId, ...withOrgScope(organizationId) },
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
      deliverables: {
        select: {
          id: true,
          title: true,
          dueDate: true,
          completionState: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      documents: {
        select: {
          id: true,
          filename: true,
          mimeType: true,
          sizeBytes: true,
          extractionStatus: true,
          uploadedById: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
      revisions: {
        orderBy: { revisionNumber: "desc" },
        take: 1,
        select: { revisionNumber: true },
      },
      riskIssues: {
        select: {
          id: true,
          type: true,
          severity: true,
          status: true,
          note: true,
          resolutionNote: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
      _count: {
        select: { parties: true },
      },
    },
  });
}

/** Narrow athlete read for packet summary context. */
export async function findAthleteForPacket(
  athleteId: string,
  organizationId: string,
) {
  return db.athlete.findFirst({
    where: { id: athleteId, organizationId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      sport: true,
      position: true,
      eligibilityStatus: true,
      schoolHistories: {
        where: { endDate: null },
        orderBy: { startDate: "desc" },
        take: 1,
        select: { institution: true },
      },
    },
  });
}

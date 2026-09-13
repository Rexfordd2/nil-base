/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include organizationId in the WHERE clause.
 */
import type { Prisma } from "@prisma/client";
import { db, withOrgScope } from "@/lib/database";
import { writeClient } from "@/lib/database/writes";
import type {
  AiRunJobType,
  AiRunStatus,
  AiSuggestionKind,
  AiSuggestionStatus,
} from "./types";

// ─── AiRun writes ─────────────────────────────────────────────────────────────

export async function insertAiRun(
  data: {
    organizationId: string;
    jobType: AiRunJobType;
    documentId?: string | null;
    dealId?: string | null;
    packetId?: string | null;
    inputContextJson?: Record<string, unknown> | null;
  },
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).aiRun.create({
    data: {
      organizationId: data.organizationId,
      jobType: data.jobType as never,
      status: "PENDING" as never,
      documentId: data.documentId ?? null,
      dealId: data.dealId ?? null,
      packetId: data.packetId ?? null,
      inputContextJson: (data.inputContextJson ?? null) as never,
    },
    select: {
      id: true,
      organizationId: true,
      jobType: true,
      status: true,
      documentId: true,
      dealId: true,
      packetId: true,
      failureReason: true,
      latencyMs: true,
      modelId: true,
      createdAt: true,
    },
  });
}

export async function updateAiRun(
  id: string,
  organizationId: string,
  data: {
    status: AiRunStatus;
    modelId?: string | null;
    outputRaw?: string | null;
    latencyMs?: number | null;
    failureReason?: string | null;
  },
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).aiRun.update({
    where: { id },
    data: {
      status: data.status as never,
      ...(data.modelId !== undefined ? { modelId: data.modelId } : {}),
      ...(data.outputRaw !== undefined ? { outputRaw: data.outputRaw } : {}),
      ...(data.latencyMs !== undefined ? { latencyMs: data.latencyMs } : {}),
      ...(data.failureReason !== undefined ? { failureReason: data.failureReason } : {}),
    },
    select: {
      id: true,
      organizationId: true,
      jobType: true,
      status: true,
      documentId: true,
      dealId: true,
      packetId: true,
      failureReason: true,
      latencyMs: true,
      modelId: true,
      createdAt: true,
    },
  });
}

// ─── AiSuggestion writes ──────────────────────────────────────────────────────

export async function insertAiSuggestions(
  suggestions: Array<{
    organizationId: string;
    runId: string;
    dealId?: string | null;
    documentId?: string | null;
    packetId?: string | null;
    kind: AiSuggestionKind;
    label: string;
    content: string;
    sourceSnippet?: string | null;
  }>,
  tx?: Prisma.TransactionClient,
) {
  if (suggestions.length === 0) return [];
  const client = writeClient(tx);
  const rows = [];
  for (const s of suggestions) {
    rows.push(
      await client.aiSuggestion.create({
        data: {
          organizationId: s.organizationId,
          runId: s.runId,
          dealId: s.dealId ?? null,
          documentId: s.documentId ?? null,
          packetId: s.packetId ?? null,
          kind: s.kind as never,
          label: s.label,
          content: s.content,
          sourceSnippet: s.sourceSnippet ?? null,
          status: "PENDING_REVIEW" as never,
        },
        select: { id: true, kind: true, label: true, status: true },
      }),
    );
  }
  return rows;
}

export async function updateAiSuggestionStatus(
  id: string,
  organizationId: string,
  data: {
    status: AiSuggestionStatus;
    editedContent?: string | null;
    reviewerNote?: string | null;
    decidedByUserId: string;
  },
) {
  return db.aiSuggestion.update({
    where: { id },
    data: {
      status: data.status as never,
      decidedAt: new Date(),
      decidedByUserId: data.decidedByUserId,
      ...(data.editedContent !== undefined ? { editedContent: data.editedContent } : {}),
      ...(data.reviewerNote !== undefined ? { reviewerNote: data.reviewerNote } : {}),
    },
    select: {
      id: true,
      organizationId: true,
      runId: true,
      dealId: true,
      documentId: true,
      packetId: true,
      kind: true,
      label: true,
      content: true,
      sourceSnippet: true,
      editedContent: true,
      status: true,
      reviewerNote: true,
      decidedByUserId: true,
      decidedAt: true,
      createdAt: true,
    },
  });
}

// ─── AiSuggestion reads ───────────────────────────────────────────────────────

export async function findAiSuggestionById(id: string, organizationId: string) {
  return db.aiSuggestion.findFirst({
    where: { id, ...withOrgScope(organizationId) },
    select: {
      id: true,
      organizationId: true,
      runId: true,
      dealId: true,
      documentId: true,
      packetId: true,
      kind: true,
      label: true,
      content: true,
      sourceSnippet: true,
      editedContent: true,
      status: true,
      reviewerNote: true,
      decidedByUserId: true,
      decidedAt: true,
      createdAt: true,
    },
  });
}

export async function findAiSuggestionsByDeal(dealId: string, organizationId: string) {
  return db.aiSuggestion.findMany({
    where: { dealId, ...withOrgScope(organizationId) },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      organizationId: true,
      runId: true,
      dealId: true,
      documentId: true,
      packetId: true,
      kind: true,
      label: true,
      content: true,
      sourceSnippet: true,
      editedContent: true,
      status: true,
      reviewerNote: true,
      decidedByUserId: true,
      decidedAt: true,
      createdAt: true,
    },
  });
}

// ─── Context builder queries ──────────────────────────────────────────────────

export async function findDealContextForAi(dealId: string, organizationId: string) {
  return db.deal.findFirst({
    where: { id: dealId, organizationId },
    select: {
      id: true,
      organizationId: true,
      title: true,
      category: true,
      counterpartyName: true,
      compensationValue: true,
      compensationStructure: true,
      startDate: true,
      endDate: true,
      athlete: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          sport: true,
          eligibilityStatus: true,
        },
      },
      _count: {
        select: {
          documents: true,
          deliverables: true,
          riskIssues: true,
        },
      },
    },
  });
}

export async function findPacketContextForAi(packetId: string, organizationId: string) {
  return db.packet.findFirst({
    where: { id: packetId, organizationId },
    select: {
      id: true,
      dealId: true,
      version: true,
      summaryJson: true,
      deal: {
        select: {
          title: true,
          category: true,
          athlete: {
            select: { firstName: true, lastName: true },
          },
          _count: {
            select: { documents: true, riskIssues: true },
          },
          riskIssues: {
            where: { status: { in: ["OPEN", "NEEDS_REVIEW"] } },
            select: { id: true },
          },
        },
      },
    },
  });
}

// ─── Update document extraction status ───────────────────────────────────────

export async function updateDocumentExtractionStatus(
  documentId: string,
  organizationId: string,
  status: "PENDING" | "PROCESSING" | "DONE" | "FAILED",
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).document.updateMany({
    where: { id: documentId, organizationId },
    data: { extractionStatus: status as never },
  });
}

// ─── Update packet AI summary ─────────────────────────────────────────────────

export async function updatePacketAiSummary(
  packetId: string,
  organizationId: string,
  data: {
    summary: string;
    summarySourceSnippets: unknown[];
    aiSuggestionId: string;
  },
) {
  return db.packet.updateMany({
    where: { id: packetId, organizationId },
    data: {
      summary: data.summary,
      summaryAiGenerated: true,
      summarySourceSnippets: data.summarySourceSnippets as never,
      aiSuggestionId: data.aiSuggestionId,
    },
  });
}

export async function markPacketSummaryAiGenerated(
  packetId: string,
  organizationId: string,
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).packet.updateMany({
    where: { id: packetId, organizationId },
    data: { summaryAiGenerated: true },
  });
}

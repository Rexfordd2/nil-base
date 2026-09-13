/**
 * PRIVATE — do not import from outside this module.
 *
 * Every query against an org-owned table MUST include organizationId in the WHERE clause.
 *
 * This file also owns the narrow cross-domain reads of the `deals` table that the
 * review service needs for gating and context. The review module uses its own queries
 * against the deals table to avoid a circular module dependency with @/modules/deals.
 */
import type { Prisma } from "@prisma/client";
import { db, withOrgScope } from "@/lib/database";
import { writeClient } from "@/lib/database/writes";
import type { RiskSeverity, RiskIssueStatus } from "@prisma/client";

// ─── RiskIssue reads ──────────────────────────────────────────────────────────

export async function findRiskIssuesByDeal(
  dealId: string,
  organizationId: string,
) {
  return db.riskIssue.findMany({
    where: { dealId, ...withOrgScope(organizationId) },
    select: {
      id: true,
      dealId: true,
      organizationId: true,
      type: true,
      severity: true,
      status: true,
      reviewerId: true,
      note: true,
      resolutionNote: true,
      aiGenerated: true,
      sourceSnippet: true,
      aiSuggestionId: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function findRiskIssueById(id: string, organizationId: string) {
  return db.riskIssue.findFirst({
    where: { id, ...withOrgScope(organizationId) },
    select: {
      id: true,
      dealId: true,
      organizationId: true,
      type: true,
      severity: true,
      status: true,
      reviewerId: true,
      note: true,
      resolutionNote: true,
      aiGenerated: true,
      sourceSnippet: true,
      aiSuggestionId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

// ─── RiskIssue writes ─────────────────────────────────────────────────────────

export async function insertRiskIssue(data: {
  organizationId: string;
  dealId: string;
  type: string;
  severity: string;
  note?: string | null;
  reviewerId?: string | null;
  aiGenerated?: boolean;
  sourceSnippet?: string | null;
  aiSuggestionId?: string | null;
}, tx?: Prisma.TransactionClient) {
  return writeClient(tx).riskIssue.create({
    data: {
      organizationId: data.organizationId,
      dealId: data.dealId,
      type: data.type,
      severity: data.severity as RiskSeverity,
      status: "OPEN",
      note: data.note ?? null,
      reviewerId: data.reviewerId ?? null,
      aiGenerated: data.aiGenerated ?? false,
      sourceSnippet: data.sourceSnippet ?? null,
      aiSuggestionId: data.aiSuggestionId ?? null,
    },
    select: {
      id: true,
      dealId: true,
      organizationId: true,
      type: true,
      severity: true,
      status: true,
      reviewerId: true,
      note: true,
      resolutionNote: true,
      aiGenerated: true,
      sourceSnippet: true,
      aiSuggestionId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateRiskIssueRecord(
  id: string,
  organizationId: string,
  data: {
    type?: string;
    severity?: string;
    status?: string;
    note?: string | null;
    resolutionNote?: string | null;
    reviewerId?: string | null;
  },
  tx?: Prisma.TransactionClient,
) {
  const update: Record<string, unknown> = {};
  if (data.type !== undefined) update.type = data.type;
  if (data.severity !== undefined) update.severity = data.severity as RiskSeverity;
  if (data.status !== undefined) update.status = data.status as RiskIssueStatus;
  if (data.note !== undefined) update.note = data.note;
  if (data.resolutionNote !== undefined) update.resolutionNote = data.resolutionNote;
  if (data.reviewerId !== undefined) update.reviewerId = data.reviewerId;

  return writeClient(tx).riskIssue.update({
    where: { id },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: update as any,
    select: {
      id: true,
      dealId: true,
      organizationId: true,
      type: true,
      severity: true,
      status: true,
      reviewerId: true,
      note: true,
      resolutionNote: true,
      aiGenerated: true,
      sourceSnippet: true,
      aiSuggestionId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

// ─── RiskIssue counts (used by gating) ───────────────────────────────────────

/**
 * Counts issues in OPEN or NEEDS_REVIEW state — both are "active" unresolved.
 * Used for the REVIEW → READY gating check.
 */
export async function countOpenIssuesForDeal(
  dealId: string,
  organizationId: string,
): Promise<number> {
  return db.riskIssue.count({
    where: {
      dealId,
      ...withOrgScope(organizationId),
      status: { in: ["OPEN", "NEEDS_REVIEW"] },
    },
  });
}

/**
 * Counts HIGH or CRITICAL issues in OPEN or NEEDS_REVIEW state.
 * Used for the READY → SUBMITTED gating check.
 */
export async function countBlockingOpenIssuesForDeal(
  dealId: string,
  organizationId: string,
): Promise<number> {
  return db.riskIssue.count({
    where: {
      dealId,
      ...withOrgScope(organizationId),
      status: { in: ["OPEN", "NEEDS_REVIEW"] },
      severity: { in: ["HIGH", "CRITICAL"] },
    },
  });
}

// ─── Narrow deal reads (cross-domain, used by review gating and context) ─────

/**
 * Returns the fields from the deals table needed by the review service
 * for gating checks and the DealReviewState summary. This is a deliberate
 * narrow cross-domain read used to avoid a circular module dependency
 * between @/modules/review and @/modules/deals.
 */
export async function findDealForReview(dealId: string, organizationId: string) {
  return db.deal.findFirst({
    where: { id: dealId, ...withOrgScope(organizationId) },
    select: {
      id: true,
      status: true,
      assignedReviewerId: true,
      counterpartyName: true,
      category: true,
      compensationStructure: true,
      compensationValue: true,
      startDate: true,
      endDate: true,
      dueDate: true,
      _count: {
        select: {
          parties: true,
          deliverables: true,
          documents: true,
        },
      },
    },
  });
}

// ─── Deal reviewer write (cross-domain, review owns the reviewer-assignment flow) ─

/**
 * Updates assignedReviewerId on the deals table.
 * Called only by review/service.ts::assignReviewerToDeal after the
 * review:assign permission check has been satisfied.
 */
export async function setDealAssignedReviewer(
  dealId: string,
  organizationId: string,
  reviewerUserId: string | null,
  tx?: Prisma.TransactionClient,
) {
  return writeClient(tx).deal.update({
    where: { id: dealId },
    data: { assignedReviewerId: reviewerUserId },
    select: { id: true, assignedReviewerId: true },
  });
}

/**
 * Checks that a user ID belongs to the given org.
 * Used by review/service.ts to validate reviewer targets before assignment.
 */
export async function findOrgMembership(
  organizationId: string,
  userId: string,
) {
  return db.organizationMembership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { id: true, role: true },
  });
}

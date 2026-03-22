/**
 * review — public service functions.
 *
 * All functions:
 * - Call requireOrgAccess before any data access.
 * - Enforce named permissions (review:assign, review:resolve, deal:read).
 * - Include organizationId in every query via the query layer.
 * - Emit an audit event after every state-changing operation.
 *
 * This module does NOT import from @/modules/deals to avoid a circular
 * dependency (deals/service.ts imports canMarkDealReady / canSubmitDeal from here).
 * Narrow deal reads go through review/queries.ts::findDealForReview.
 */
import { requireOrgAccess } from "@/lib/auth";
import { NotFoundError, ValidationError, ForbiddenError, InvalidTransitionError } from "@/lib/errors";
import { createAuditEvent } from "@/modules/audit";
import { computeCompleteness } from "@/lib/completeness";
import { hasPacketForDeal } from "@/modules/packet-builder";
import {
  findRiskIssuesByDeal,
  findRiskIssueById,
  insertRiskIssue,
  updateRiskIssueRecord,
  countOpenIssuesForDeal,
  countBlockingOpenIssuesForDeal,
  findDealForReview,
  setDealAssignedReviewer,
  findOrgMembership,
} from "./queries";
import {
  assignReviewerSchema,
  createRiskIssueSchema,
  updateRiskIssueSchema,
  resolveRiskIssueSchema,
  dismissRiskIssueSchema,
} from "./validators";
import type {
  AssignReviewerInput,
  CreateRiskIssueInput,
  UpdateRiskIssueInput,
  ResolveRiskIssueInput,
  DismissRiskIssueInput,
  RiskIssueRecord,
  RiskIssueStatus,
  RiskSeverity,
  DealReviewState,
  GatingResult,
} from "./types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Prisma Decimal fields come back as objects with a .toNumber() method.
 * This normalises them to a plain JS number for the completeness check.
 */
function toNumber(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") return val;
  // Prisma.Decimal
  if (typeof val === "object" && val !== null && typeof (val as Record<string, unknown>).toNumber === "function") {
    return (val as { toNumber: () => number }).toNumber();
  }
  const n = Number(val);
  return isNaN(n) ? null : n;
}

type IssueRow = Awaited<ReturnType<typeof findRiskIssuesByDeal>>[number];

function toIssueRecord(row: IssueRow): RiskIssueRecord {
  return {
    id: row.id,
    dealId: row.dealId,
    orgId: row.organizationId,
    type: row.type,
    severity: row.severity as RiskSeverity,
    status: row.status as RiskIssueStatus,
    reviewerId: row.reviewerId,
    note: row.note,
    resolutionNote: row.resolutionNote,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Valid issue status state machine. */
const VALID_ISSUE_TRANSITIONS: Record<RiskIssueStatus, RiskIssueStatus[]> = {
  OPEN: ["NEEDS_REVIEW", "RESOLVED", "DISMISSED"],
  NEEDS_REVIEW: ["OPEN", "RESOLVED", "DISMISSED"],
  RESOLVED: ["OPEN"],
  DISMISSED: ["OPEN"],
};

function isValidIssueTransition(from: RiskIssueStatus, to: RiskIssueStatus): boolean {
  return VALID_ISSUE_TRANSITIONS[from]?.includes(to) ?? false;
}

// ─── assignReviewerToDeal ─────────────────────────────────────────────────────

/**
 * Assigns or unassigns a reviewer on a deal.
 * Requires review:assign permission (minimum REVIEWER role).
 * Verifies the target reviewer is an org member when assigning.
 * Emits: review.assigned
 */
export async function assignReviewerToDeal(
  input: AssignReviewerInput,
): Promise<void> {
  const ctx = await requireOrgAccess(input.orgId, "review:assign");

  const parsed = assignReviewerSchema.safeParse({
    reviewerUserId: input.reviewerUserId,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid reviewer assignment",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const deal = await findDealForReview(input.dealId, input.orgId);
  if (!deal) throw new NotFoundError("Deal", input.dealId);

  const reviewerUserId = parsed.data.reviewerUserId ?? null;

  if (reviewerUserId !== null) {
    const membership = await findOrgMembership(input.orgId, reviewerUserId);
    if (!membership) {
      throw new ForbiddenError(
        "The target reviewer is not a member of this organization.",
      );
    }
  }

  const previous = deal.assignedReviewerId;
  await setDealAssignedReviewer(input.dealId, input.orgId, reviewerUserId);

  await createAuditEvent({
    orgId: input.orgId,
    actorUserId: ctx.user.userId,
    entityType: "Deal",
    entityId: input.dealId,
    action: "review.assigned",
    before: { assignedReviewerId: previous },
    after: { assignedReviewerId: reviewerUserId },
  });
}

// ─── createRiskIssue ──────────────────────────────────────────────────────────

/**
 * Creates a manual risk issue on a deal.
 * Requires review:resolve permission (minimum REVIEWER role).
 * Emits: risk-issue.created
 */
export async function createRiskIssue(
  input: CreateRiskIssueInput,
): Promise<RiskIssueRecord> {
  const ctx = await requireOrgAccess(input.orgId, "review:resolve");

  const parsed = createRiskIssueSchema.safeParse({
    dealId: input.dealId,
    type: input.type,
    severity: input.severity,
    note: input.note,
    reviewerUserId: input.reviewerUserId,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid risk issue data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const deal = await findDealForReview(parsed.data.dealId, input.orgId);
  if (!deal) throw new NotFoundError("Deal", parsed.data.dealId);

  const row = await insertRiskIssue({
    organizationId: input.orgId,
    dealId: parsed.data.dealId,
    type: parsed.data.type,
    severity: parsed.data.severity,
    note: parsed.data.note ?? null,
    reviewerId: parsed.data.reviewerUserId ?? ctx.user.userId,
  });

  await createAuditEvent({
    orgId: input.orgId,
    actorUserId: ctx.user.userId,
    entityType: "RiskIssue",
    entityId: row.id,
    action: "risk-issue.created",
    after: {
      dealId: row.dealId,
      type: row.type,
      severity: row.severity,
      status: row.status,
    },
  });

  return toIssueRecord(row);
}

// ─── updateRiskIssue ──────────────────────────────────────────────────────────

/**
 * Updates type, severity, status, note, resolutionNote, or reviewer on a risk issue.
 * Enforces the issue status state machine.
 * Requires review:resolve permission.
 * Emits: risk-issue.updated
 */
export async function updateRiskIssue(
  input: UpdateRiskIssueInput,
): Promise<RiskIssueRecord> {
  const ctx = await requireOrgAccess(input.orgId, "review:resolve");

  const parsed = updateRiskIssueSchema.safeParse({
    type: input.type,
    severity: input.severity,
    status: input.status,
    note: input.note,
    resolutionNote: input.resolutionNote,
    reviewerUserId: input.reviewerUserId,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid issue update",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const existing = await findRiskIssueById(input.issueId, input.orgId);
  if (!existing) throw new NotFoundError("RiskIssue", input.issueId);

  const fromStatus = existing.status as RiskIssueStatus;
  const toStatus: RiskIssueStatus = parsed.data.status ?? fromStatus;

  if (toStatus !== fromStatus && !isValidIssueTransition(fromStatus, toStatus)) {
    throw new InvalidTransitionError(fromStatus, toStatus);
  }

  const updateData: Parameters<typeof updateRiskIssueRecord>[2] = {};
  if (parsed.data.type !== undefined) updateData.type = parsed.data.type;
  if (parsed.data.severity !== undefined) updateData.severity = parsed.data.severity;
  if (parsed.data.status !== undefined) updateData.status = parsed.data.status;
  if (parsed.data.note !== undefined) updateData.note = parsed.data.note;
  if (parsed.data.resolutionNote !== undefined) updateData.resolutionNote = parsed.data.resolutionNote;
  if (parsed.data.reviewerUserId !== undefined) updateData.reviewerId = parsed.data.reviewerUserId;

  const row = await updateRiskIssueRecord(input.issueId, input.orgId, updateData);

  await createAuditEvent({
    orgId: input.orgId,
    actorUserId: ctx.user.userId,
    entityType: "RiskIssue",
    entityId: input.issueId,
    action: "risk-issue.updated",
    before: { status: fromStatus, severity: existing.severity },
    after: {
      status: toStatus,
      severity: parsed.data.severity ?? existing.severity,
    },
  });

  return toIssueRecord(row);
}

// ─── resolveRiskIssue ─────────────────────────────────────────────────────────

/**
 * Marks a risk issue as RESOLVED with a required resolution note.
 * Requires review:resolve permission.
 * Emits: risk-issue.resolved
 */
export async function resolveRiskIssue(
  input: ResolveRiskIssueInput,
): Promise<RiskIssueRecord> {
  const ctx = await requireOrgAccess(input.orgId, "review:resolve");

  const parsed = resolveRiskIssueSchema.safeParse({
    resolutionNote: input.resolutionNote,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Resolution note is required",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const existing = await findRiskIssueById(input.issueId, input.orgId);
  if (!existing) throw new NotFoundError("RiskIssue", input.issueId);

  const fromStatus = existing.status as RiskIssueStatus;

  if (!isValidIssueTransition(fromStatus, "RESOLVED")) {
    throw new InvalidTransitionError(fromStatus, "RESOLVED");
  }

  const row = await updateRiskIssueRecord(input.issueId, input.orgId, {
    status: "RESOLVED",
    resolutionNote: parsed.data.resolutionNote,
  });

  await createAuditEvent({
    orgId: input.orgId,
    actorUserId: ctx.user.userId,
    entityType: "RiskIssue",
    entityId: input.issueId,
    action: "risk-issue.resolved",
    before: { status: fromStatus },
    after: { status: "RESOLVED", resolutionNote: parsed.data.resolutionNote },
  });

  return toIssueRecord(row);
}

// ─── dismissRiskIssue ─────────────────────────────────────────────────────────

/**
 * Marks a risk issue as DISMISSED.
 * Requires review:resolve permission.
 * Emits: risk-issue.dismissed
 */
export async function dismissRiskIssue(
  input: DismissRiskIssueInput,
): Promise<RiskIssueRecord> {
  const ctx = await requireOrgAccess(input.orgId, "review:resolve");

  const parsed = dismissRiskIssueSchema.safeParse({
    resolutionNote: input.resolutionNote,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid dismissal data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const existing = await findRiskIssueById(input.issueId, input.orgId);
  if (!existing) throw new NotFoundError("RiskIssue", input.issueId);

  const fromStatus = existing.status as RiskIssueStatus;

  if (!isValidIssueTransition(fromStatus, "DISMISSED")) {
    throw new InvalidTransitionError(fromStatus, "DISMISSED");
  }

  const row = await updateRiskIssueRecord(input.issueId, input.orgId, {
    status: "DISMISSED",
    ...(parsed.data.resolutionNote
      ? { resolutionNote: parsed.data.resolutionNote }
      : {}),
  });

  await createAuditEvent({
    orgId: input.orgId,
    actorUserId: ctx.user.userId,
    entityType: "RiskIssue",
    entityId: input.issueId,
    action: "risk-issue.dismissed",
    before: { status: fromStatus },
    after: { status: "DISMISSED" },
  });

  return toIssueRecord(row);
}

// ─── listRiskIssuesForDeal ────────────────────────────────────────────────────

/**
 * Returns all risk issues for a deal. Any org member with deal:read may view issues.
 */
export async function listRiskIssuesForDeal(
  orgId: string,
  dealId: string,
): Promise<RiskIssueRecord[]> {
  await requireOrgAccess(orgId, "deal:read");

  const deal = await findDealForReview(dealId, orgId);
  if (!deal) throw new NotFoundError("Deal", dealId);

  const rows = await findRiskIssuesByDeal(dealId, orgId);
  return rows.map(toIssueRecord);
}

// ─── getDealReviewState ───────────────────────────────────────────────────────

/**
 * Returns the full review state for a deal: assigned reviewer, completeness,
 * issue list, and open/resolved/dismissed counts.
 * Requires deal:read.
 */
export async function getDealReviewState(
  orgId: string,
  dealId: string,
): Promise<DealReviewState> {
  await requireOrgAccess(orgId, "deal:read");

  const deal = await findDealForReview(dealId, orgId);
  if (!deal) throw new NotFoundError("Deal", dealId);

  const issues = await findRiskIssuesByDeal(dealId, orgId);

  const completeness = computeCompleteness({
    counterpartyName: deal.counterpartyName,
    category: deal.category,
    compensationStructure: deal.compensationStructure,
    compensationValue: toNumber(deal.compensationValue),
    startDate: deal.startDate,
    endDate: deal.endDate,
    dueDate: deal.dueDate,
    partyCount: deal._count.parties,
    deliverableCount: deal._count.deliverables,
    documentCount: deal._count.documents,
  });

  const statusCounts = issues.reduce(
    (acc, issue) => {
      const s = issue.status as RiskIssueStatus;
      acc[s] = (acc[s] ?? 0) + 1;
      return acc;
    },
    {} as Partial<Record<RiskIssueStatus, number>>,
  );

  return {
    dealId,
    assignedReviewerId: deal.assignedReviewerId,
    completeness,
    issues: issues.map(toIssueRecord),
    openCount: statusCounts["OPEN"] ?? 0,
    needsReviewCount: statusCounts["NEEDS_REVIEW"] ?? 0,
    resolvedCount: statusCounts["RESOLVED"] ?? 0,
    dismissedCount: statusCounts["DISMISSED"] ?? 0,
  };
}

// ─── canMarkDealReady ─────────────────────────────────────────────────────────

/**
 * Determines whether a deal may transition to READY status.
 *
 * Gating rules:
 * - Completeness check must pass (all required fields present)
 * - No issues in OPEN or NEEDS_REVIEW state remain
 *
 * Does not throw. Returns a structured GatingResult so the UI can surface
 * specific denial reasons without making an additional round-trip.
 */
export async function canMarkDealReady(
  orgId: string,
  dealId: string,
): Promise<GatingResult> {
  const deal = await findDealForReview(dealId, orgId);
  if (!deal) {
    return { allowed: false, reasons: ["Deal not found."] };
  }

  const completeness = computeCompleteness({
    counterpartyName: deal.counterpartyName,
    category: deal.category,
    compensationStructure: deal.compensationStructure,
    compensationValue: toNumber(deal.compensationValue),
    startDate: deal.startDate,
    endDate: deal.endDate,
    dueDate: deal.dueDate,
    partyCount: deal._count.parties,
    deliverableCount: deal._count.deliverables,
    documentCount: deal._count.documents,
  });

  const reasons: string[] = [];

  if (!completeness.isComplete) {
    reasons.push(
      `Completeness check failed: ${completeness.missingFields.join(", ")}`,
    );
  }

  const openCount = await countOpenIssuesForDeal(dealId, orgId);
  if (openCount > 0) {
    reasons.push(
      `${openCount} open risk issue${openCount === 1 ? "" : "s"} must be resolved or dismissed before the deal can be marked Ready.`,
    );
  }

  return { allowed: reasons.length === 0, reasons };
}

// ─── canSubmitDeal ────────────────────────────────────────────────────────────

/**
 * Determines whether a deal may transition to SUBMITTED status.
 *
 * Gating rules:
 * - Completeness check must pass
 * - No HIGH or CRITICAL issues in OPEN or NEEDS_REVIEW state remain
 * - At least one packet must have been generated for the deal
 *
 * Does not throw. Returns a structured GatingResult.
 */
export async function canSubmitDeal(
  orgId: string,
  dealId: string,
): Promise<GatingResult> {
  const deal = await findDealForReview(dealId, orgId);
  if (!deal) {
    return { allowed: false, reasons: ["Deal not found."] };
  }

  const completeness = computeCompleteness({
    counterpartyName: deal.counterpartyName,
    category: deal.category,
    compensationStructure: deal.compensationStructure,
    compensationValue: toNumber(deal.compensationValue),
    startDate: deal.startDate,
    endDate: deal.endDate,
    dueDate: deal.dueDate,
    partyCount: deal._count.parties,
    deliverableCount: deal._count.deliverables,
    documentCount: deal._count.documents,
  });

  const reasons: string[] = [];

  if (!completeness.isComplete) {
    reasons.push(
      `Completeness check failed: ${completeness.missingFields.join(", ")}`,
    );
  }

  const blockingCount = await countBlockingOpenIssuesForDeal(dealId, orgId);
  if (blockingCount > 0) {
    reasons.push(
      `${blockingCount} open HIGH or CRITICAL issue${blockingCount === 1 ? "" : "s"} must be resolved or dismissed before submission.`,
    );
  }

  const packetExists = await hasPacketForDeal(orgId, dealId);
  if (!packetExists) {
    reasons.push(
      "A packet must be generated before this deal can be submitted.",
    );
  }

  return { allowed: reasons.length === 0, reasons };
}

// ─── countOpenIssues (legacy export used by workflow gating) ──────────────────

/**
 * Returns the count of OPEN or NEEDS_REVIEW issues for a deal.
 * Public export so deals/service.ts can call it without importing the full gating function.
 */
export async function countOpenIssues(
  dealId: string,
  orgId: string,
): Promise<number> {
  return countOpenIssuesForDeal(dealId, orgId);
}

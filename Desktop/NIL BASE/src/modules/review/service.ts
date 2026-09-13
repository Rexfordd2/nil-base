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
import { appendTransactionalAudit } from "@/modules/audit/transactional";
import { db } from "@/lib/database";
import { computeCompleteness } from "@/lib/completeness";
import { emitWorkflowNotification, NOTIFICATION_TYPES } from "@/modules/notifications";
import { hasPacketForDeal } from "@/modules/packet-builder";
import { getOrgConfig } from "@/modules/orgs";
import { recordMetricEvent } from "@/modules/analytics";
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
  const r = row as typeof row & {
    aiGenerated?: boolean;
    sourceSnippet?: string | null;
    aiSuggestionId?: string | null;
  };
  return {
    id: r.id,
    dealId: r.dealId,
    orgId: r.organizationId,
    type: r.type,
    severity: r.severity as RiskSeverity,
    status: r.status as RiskIssueStatus,
    reviewerId: r.reviewerId,
    note: r.note,
    resolutionNote: r.resolutionNote,
    aiGenerated: r.aiGenerated ?? false,
    sourceSnippet: r.sourceSnippet ?? null,
    aiSuggestionId: r.aiSuggestionId ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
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
  await db.$transaction(async (tx) => {
    await setDealAssignedReviewer(input.dealId, input.orgId, reviewerUserId, tx);
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Deal",
      entityId: input.dealId,
      action: "review.assigned",
      before: { assignedReviewerId: previous },
      after: { assignedReviewerId: reviewerUserId },
    });
  });

  if (reviewerUserId && reviewerUserId !== ctx.user.userId) {
    await emitWorkflowNotification({
      orgId: input.orgId,
      recipientUserId: reviewerUserId,
      type: NOTIFICATION_TYPES.REVIEWER_ASSIGNED,
      message: `You have been assigned as reviewer for deal ${input.dealId}.`,
      linkedEntityType: "Deal",
      linkedEntityId: input.dealId,
      dedupeKey: `review.assigned:${input.dealId}:${reviewerUserId}`,
    });
  }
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

  const row = await db.$transaction(async (tx) => {
    const created = await insertRiskIssue(
      {
        organizationId: input.orgId,
        dealId: parsed.data.dealId,
        type: parsed.data.type,
        severity: parsed.data.severity,
        note: parsed.data.note ?? null,
        reviewerId: parsed.data.reviewerUserId ?? ctx.user.userId,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "RiskIssue",
      entityId: created.id,
      action: "risk-issue.created",
      after: {
        dealId: created.dealId,
        type: created.type,
        severity: created.severity,
        status: created.status,
      },
    });
    return created;
  });

  // Notify the assigned reviewer about the new issue (if distinct from the actor).
  const reviewerTarget = parsed.data.reviewerUserId ?? ctx.user.userId;
  if (reviewerTarget !== ctx.user.userId && deal.assignedReviewerId) {
    await emitWorkflowNotification({
      orgId: input.orgId,
      recipientUserId: deal.assignedReviewerId,
      type: NOTIFICATION_TYPES.RISK_ISSUE_CREATED,
      message: `New ${row.severity} risk issue on deal: ${row.type}`,
      linkedEntityType: "RiskIssue",
      linkedEntityId: row.id,
      dedupeKey: `risk.issue.created:${row.id}`,
    });
  }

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

  const row = await db.$transaction(async (tx) => {
    const updated = await updateRiskIssueRecord(input.issueId, input.orgId, updateData, tx);
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "RiskIssue",
      entityId: input.issueId,
      action: "risk-issue.updated",
      before: { status: fromStatus, severity: existing.severity },
      after: {
        status: toStatus,
        severity: parsed.data.severity ?? existing.severity,
      },
    });
    return updated;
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

  const row = await db.$transaction(async (tx) => {
    const updated = await updateRiskIssueRecord(
      input.issueId,
      input.orgId,
      {
        status: "RESOLVED",
        resolutionNote: parsed.data.resolutionNote,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "RiskIssue",
      entityId: input.issueId,
      action: "risk-issue.resolved",
      before: { status: fromStatus },
      after: { status: "RESOLVED", resolutionNote: parsed.data.resolutionNote },
    });
    return updated;
  });

  if (existing.reviewerId && existing.reviewerId !== ctx.user.userId) {
    await emitWorkflowNotification({
      orgId: input.orgId,
      recipientUserId: existing.reviewerId,
      type: NOTIFICATION_TYPES.RISK_ISSUE_RESOLVED,
      message: `Risk issue resolved: ${existing.type}`,
      linkedEntityType: "RiskIssue",
      linkedEntityId: input.issueId,
      dedupeKey: `risk.issue.resolved:${input.issueId}`,
    });
  }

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

  const row = await db.$transaction(async (tx) => {
    const updated = await updateRiskIssueRecord(
      input.issueId,
      input.orgId,
      {
        status: "DISMISSED",
        ...(parsed.data.resolutionNote ? { resolutionNote: parsed.data.resolutionNote } : {}),
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "RiskIssue",
      entityId: input.issueId,
      action: "risk-issue.dismissed",
      before: { status: fromStatus },
      after: { status: "DISMISSED" },
    });
    return updated;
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

  const result: DealReviewState = {
    dealId,
    assignedReviewerId: deal.assignedReviewerId,
    completeness,
    issues: issues.map(toIssueRecord),
    openCount: statusCounts["OPEN"] ?? 0,
    needsReviewCount: statusCounts["NEEDS_REVIEW"] ?? 0,
    resolvedCount: statusCounts["RESOLVED"] ?? 0,
    dismissedCount: statusCounts["DISMISSED"] ?? 0,
  };

  // Analytics: record first reviewer touch (idempotent; fires once per deal).
  void recordMetricEvent(
    {
      orgId,
      dealId,
      eventType: "REVIEWER_FIRST_TOUCHED",
      metadataJson: { isComplete: completeness.isComplete, missingFields: completeness.missingFields },
    },
    { onlyIfFirst: true },
  );

  return result;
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
  const [deal, orgConfig] = await Promise.all([
    findDealForReview(dealId, orgId),
    getOrgConfig(orgId).catch(() => null),
  ]);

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

  // Rule flag: blockReadyOnAnyOpenIssue (default: true — any open issue blocks READY)
  const blockOnAny = orgConfig?.reviewRules.blockReadyOnAnyOpenIssue ?? true;
  if (blockOnAny) {
    const openCount = await countOpenIssuesForDeal(dealId, orgId);
    if (openCount > 0) {
      reasons.push(
        `${openCount} open risk issue${openCount === 1 ? "" : "s"} must be resolved or dismissed before the deal can be marked Ready.`,
      );
    }
  } else {
    // Relaxed: only HIGH/CRITICAL open issues block READY
    const blockingCount = await countBlockingOpenIssuesForDeal(dealId, orgId);
    if (blockingCount > 0) {
      reasons.push(
        `${blockingCount} open HIGH or CRITICAL issue${blockingCount === 1 ? "" : "s"} must be resolved or dismissed before the deal can be marked Ready.`,
      );
    }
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
  const [deal, orgConfig] = await Promise.all([
    findDealForReview(dealId, orgId),
    getOrgConfig(orgId).catch(() => null),
  ]);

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

  // Rule flag: blockSubmitOnHighCriticalOnly (default: true — only HIGH/CRITICAL blocks SUBMIT)
  const strictSubmit = !(orgConfig?.reviewRules.blockSubmitOnHighCriticalOnly ?? true);
  if (strictSubmit) {
    // Strictest: any open issue blocks SUBMIT
    const openCount = await countOpenIssuesForDeal(dealId, orgId);
    if (openCount > 0) {
      reasons.push(
        `${openCount} open issue${openCount === 1 ? "" : "s"} must be resolved or dismissed before submission.`,
      );
    }
  } else {
    // Default: only HIGH/CRITICAL blocks SUBMIT
    const blockingCount = await countBlockingOpenIssuesForDeal(dealId, orgId);
    if (blockingCount > 0) {
      reasons.push(
        `${blockingCount} open HIGH or CRITICAL issue${blockingCount === 1 ? "" : "s"} must be resolved or dismissed before submission.`,
      );
    }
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

// ─── insertRiskIssueFromAiSuggestion ──────────────────────────────────────────

/**
 * Creates a RiskIssue from an accepted AI RED_FLAG suggestion.
 * Sets aiGenerated=true and stores the source snippet for provenance.
 *
 * Called by ai-assist/actions.ts after acceptAiSuggestion succeeds.
 * Does NOT require a separate requireOrgAccess check — the caller (acceptAiSuggestion)
 * already verified review:resolve for this org.
 *
 * Emits: risk-issue.ai-created
 */
export async function insertRiskIssueFromAiSuggestion(input: {
  orgId: string;
  dealId: string;
  suggestionId: string;
  label: string;
  content: string;
  sourceSnippet: string | null;
  actorUserId: string;
}): Promise<{ id: string }> {
  const severity = input.label.startsWith("[CRITICAL]")
    ? "CRITICAL"
    : input.label.startsWith("[HIGH]")
      ? "HIGH"
      : input.label.startsWith("[MEDIUM]")
        ? "MEDIUM"
        : "LOW";

  const cleanLabel = input.label.replace(/^\[(CRITICAL|HIGH|MEDIUM|LOW)\]\s*/, "");

  const row = await db.$transaction(async (tx) => {
    const created = await insertRiskIssue(
      {
        organizationId: input.orgId,
        dealId: input.dealId,
        type: cleanLabel,
        severity,
        note: input.content,
        reviewerId: input.actorUserId,
        aiGenerated: true,
        sourceSnippet: input.sourceSnippet,
        aiSuggestionId: input.suggestionId,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: input.actorUserId },
      entityType: "RiskIssue",
      entityId: created.id,
      action: "risk-issue.ai-created",
      after: {
        dealId: created.dealId,
        type: created.type,
        severity: created.severity,
        status: created.status,
        aiGenerated: true,
        suggestionId: input.suggestionId,
      },
    });
    return created;
  });

  return { id: row.id };
}

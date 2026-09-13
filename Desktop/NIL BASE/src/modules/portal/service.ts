/**
 * portal — public service functions.
 *
 * Operator-facing functions use requireOrgAccess with portal task permissions.
 * Athlete-facing functions use requireAthletePortalContext and verify ownership
 * (athleteId match on every query) — never broad org-role shortcuts.
 *
 * All writes emit audit events. Evidence uploads are append-only.
 */
import { requireOrgAccess } from "@/lib/auth";
import { requireAthletePortalContext } from "@/lib/auth/require-athlete-portal-context";
import { NotFoundError, ValidationError, ForbiddenError } from "@/lib/errors";
import { appendTransactionalAudit } from "@/modules/audit/transactional";
import { createTimelineEvent } from "@/modules/timeline";
import { emitWorkflowNotification, NOTIFICATION_TYPES } from "@/modules/notifications";
import { generateUploadUrl, buildStorageKey } from "@/lib/storage";
import { db, withOrgScope } from "@/lib/database";
import {
  insertPortalTask,
  findPortalTask,
  findPortalTasksByAthlete,
  findPortalTasksByDeal,
  updatePortalTaskComplete,
  updatePortalTaskRejected,
  countPendingTasksByAthlete,
} from "./queries";
import {
  createMissingItemTaskSchema,
  submitEvidenceSchema,
  approveOrRejectSchema,
  rejectSubmissionSchema,
} from "./validators";
import type {
  PortalTaskRecord,
  PortalTaskSummary,
  AthletePortalContext,
  CreateMissingItemTaskInput,
  EvidenceSubmission,
} from "./types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

type RawTask = Awaited<ReturnType<typeof findPortalTask>>;

function toRecord(row: NonNullable<RawTask>): PortalTaskRecord {
  return {
    id: row.id,
    orgId: row.organizationId,
    athleteId: row.athleteId,
    dealId: row.dealId,
    packetId: row.packetId,
    type: row.type as PortalTaskRecord["type"],
    status: row.status as PortalTaskRecord["status"],
    title: row.title,
    description: row.description,
    checklistCode: row.checklistCode,
    requestedDocumentLabel: row.requestedDocumentLabel,
    requiresApproval: row.requiresApproval,
    dueDate: row.dueDate,
    createdByUserId: row.createdByUserId,
    completedAt: row.completedAt,
    rejectedAt: row.rejectedAt,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toSummary(row: NonNullable<RawTask>): PortalTaskSummary {
  return {
    id: row.id,
    type: row.type as PortalTaskSummary["type"],
    status: row.status as PortalTaskSummary["status"],
    title: row.title,
    description: row.description,
    requestedDocumentLabel: row.requestedDocumentLabel,
    requiresApproval: row.requiresApproval,
    dueDate: row.dueDate,
    dealId: row.dealId,
    packetId: row.packetId,
    completedAt: row.completedAt,
    rejectedAt: row.rejectedAt,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt,
    submittedDocuments: row.documents.map((d) => ({
      id: d.id,
      filename: d.filename,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      createdAt: d.createdAt,
    })),
  };
}

// ─── Operator: createMissingItemTask ─────────────────────────────────────────

/**
 * Creates a missing-item or approval task visible to the athlete in their portal.
 * Emits: portal.task.created
 */
export async function createMissingItemTask(
  input: CreateMissingItemTaskInput,
): Promise<PortalTaskRecord> {
  const ctx = await requireOrgAccess(input.orgId, "portal:task:create");

  const parsed = createMissingItemTaskSchema.safeParse({
    athleteId: input.athleteId,
    dealId: input.dealId,
    packetId: input.packetId,
    type: input.type ?? "MISSING_EVIDENCE",
    title: input.title,
    description: input.description,
    checklistCode: input.checklistCode,
    requestedDocumentLabel: input.requestedDocumentLabel,
    requiresApproval: input.requiresApproval,
    dueDate: input.dueDate,
  });

  if (!parsed.success) {
    throw new ValidationError("Invalid task input", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }

  // Verify athlete and deal belong to this org.
  const deal = await db.deal.findFirst({
    where: {
      id: parsed.data.dealId,
      athleteId: parsed.data.athleteId,
      ...withOrgScope(input.orgId),
    },
    select: { id: true, athleteId: true },
  });

  if (!deal) {
    throw new NotFoundError("Deal", parsed.data.dealId);
  }

  const task = await db.$transaction(async (tx) => {
    const created = await insertPortalTask(
      {
        organizationId: input.orgId,
        athleteId: parsed.data.athleteId,
        dealId: parsed.data.dealId,
        packetId: parsed.data.packetId ?? null,
        type: parsed.data.type,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        checklistCode: parsed.data.checklistCode ?? null,
        requestedDocumentLabel: parsed.data.requestedDocumentLabel ?? null,
        requiresApproval: parsed.data.requiresApproval,
        dueDate: parsed.data.dueDate ?? null,
        createdByUserId: ctx.user.userId,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "PortalTask",
      entityId: created.id,
      action: "portal.task.created",
      after: {
        athleteId: created.athleteId,
        dealId: created.dealId,
        type: created.type,
        title: created.title,
      },
    });
    return created;
  });

  await createTimelineEvent({
    orgId: input.orgId,
    athleteId: task.athleteId,
    dealId: task.dealId,
    actorUserId: ctx.user.userId,
    eventType: "TASK_CREATED",
    note: `Task created: ${task.title}`,
    dedupeKey: `task.created:${task.id}`,
  });

  // Notify the athlete (portalUser) if they have a linked user account.
  const athleteRecord = await db.athlete.findFirst({
    where: { id: task.athleteId, organizationId: input.orgId },
    select: { portalUserId: true },
  });
  if (athleteRecord?.portalUserId) {
    await emitWorkflowNotification({
      orgId: input.orgId,
      recipientUserId: athleteRecord.portalUserId,
      type: NOTIFICATION_TYPES.ATHLETE_TASK_CREATED,
      message: `New task assigned: ${task.title}`,
      linkedEntityType: "PortalTask",
      linkedEntityId: task.id,
      dedupeKey: `athlete.task.created:${task.id}`,
    });
  }

  return toRecord(task);
}

// ─── Operator: listSubmittedEvidenceForDeal ──────────────────────────────────

/**
 * Operator view of athlete-submitted documents for a deal.
 * Returns all portal tasks with their submitted evidence documents.
 */
export async function listSubmittedEvidenceForDeal(
  orgId: string,
  dealId: string,
): Promise<PortalTaskSummary[]> {
  await requireOrgAccess(orgId, "portal:task:review");

  const tasks = await findPortalTasksByDeal(dealId, orgId);
  return tasks.map(toSummary);
}

// ─── Athlete: getAthletePortalContext ─────────────────────────────────────────

/**
 * Returns the athlete's portal context: profile, deal list, pending task count.
 * Used to boot the portal page with minimal data.
 */
export async function getAthletePortalContext(orgId: string): Promise<AthletePortalContext> {
  const portalCtx = await requireAthletePortalContext(orgId);

  const [deals, pendingCount] = await Promise.all([
    db.deal.findMany({
      where: {
        athleteId: portalCtx.athleteId,
        organizationId: orgId,
      },
      select: { id: true, title: true, category: true, status: true },
      orderBy: { updatedAt: "desc" },
    }),
    countPendingTasksByAthlete(portalCtx.athleteId, orgId),
  ]);

  return {
    athleteId: portalCtx.athleteId,
    athleteFirstName: portalCtx.athleteFirstName,
    athleteLastName: portalCtx.athleteLastName,
    orgId,
    pendingTaskCount: pendingCount,
    deals: deals.map((d) => ({
      id: d.id,
      title: d.title,
      category: d.category,
      status: d.status,
    })),
  };
}

// ─── Athlete: listAthleteTasks ────────────────────────────────────────────────

/**
 * Returns all tasks for the authenticated athlete (scoped to org).
 * Ownership verified via requireAthletePortalContext.
 */
export async function listAthleteTasks(orgId: string): Promise<PortalTaskSummary[]> {
  const portalCtx = await requireAthletePortalContext(orgId);
  const tasks = await findPortalTasksByAthlete(portalCtx.athleteId, orgId);
  return tasks.map(toSummary);
}

/** @deprecated Use listAthleteTasks. */
export async function listPendingTasksForAthlete(
  _athleteUserId: string,
  orgId: string,
): Promise<PortalTaskSummary[]> {
  return listAthleteTasks(orgId);
}

// ─── Athlete: submitMissingItemEvidence ──────────────────────────────────────

/**
 * Generates a pre-signed upload URL for the athlete to submit evidence for a task.
 * Creates the Document record and links it to the portal task.
 * Emits: portal.evidence.submitted
 */
export async function submitMissingItemEvidence(
  orgId: string,
  input: {
    taskId: string;
    dealId: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
  },
): Promise<EvidenceSubmission> {
  const portalCtx = await requireAthletePortalContext(orgId, input.dealId);

  const parsed = submitEvidenceSchema.safeParse({
    taskId: input.taskId,
    dealId: input.dealId,
    filename: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
  });

  if (!parsed.success) {
    throw new ValidationError("Invalid evidence input", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }

  // Verify the task belongs to this athlete+deal.
  const task = await findPortalTask(parsed.data.taskId, orgId);
  if (!task) throw new NotFoundError("PortalTask", parsed.data.taskId);

  if (task.athleteId !== portalCtx.athleteId) {
    throw new ForbiddenError("You do not have access to this task.");
  }
  // Verify the task is actually associated with the deal the athlete claimed.
  // Without this an athlete with multiple deals could pair a task from deal A
  // with dealId B, writing a Document with the wrong dealId.
  if (task.dealId !== parsed.data.dealId) {
    throw new ForbiddenError("Task does not belong to the specified deal.");
  }
  if (task.status === "COMPLETE") {
    throw new ValidationError("This task has already been completed.");
  }
  if (task.status === "REJECTED") {
    throw new ValidationError("This task has been rejected. Contact your advisor.");
  }

  // Build deterministic storage key.
  const documentId = crypto.randomUUID();
  const storageKey = buildStorageKey({
    orgId,
    entityType: "athletes",
    entityId: portalCtx.athleteId,
    filename: parsed.data.filename,
  });

  // Generate pre-signed upload URL.
  const { uploadUrl, expiresAt } = await generateUploadUrl({
    storageKey,
    mimeType: parsed.data.mimeType,
    sizeBytes: parsed.data.sizeBytes,
  });

  await db.$transaction(async (tx) => {
    await tx.document.create({
      data: {
        id: documentId,
        organizationId: orgId,
        athleteId: portalCtx.athleteId,
        dealId: parsed.data.dealId,
        portalTaskId: task.id,
        submittedByAthleteUserId: portalCtx.userId,
        filename: parsed.data.filename,
        mimeType: parsed.data.mimeType,
        sizeBytes: parsed.data.sizeBytes,
        storageKey,
        extractionStatus: "PENDING",
        uploadedById: portalCtx.userId,
      },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: portalCtx.userId },
      entityType: "Document",
      entityId: documentId,
      action: "portal.evidence.submitted",
      after: {
        taskId: task.id,
        athleteId: portalCtx.athleteId,
        dealId: parsed.data.dealId,
        filename: parsed.data.filename,
      },
    });
  });

  await createTimelineEvent({
    orgId,
    athleteId: portalCtx.athleteId,
    dealId: parsed.data.dealId,
    actorUserId: portalCtx.userId,
    eventType: "EVIDENCE_SUBMITTED",
    note: `Submitted evidence: ${parsed.data.filename}`,
    dedupeKey: `evidence.submitted:${documentId}`,
  });

  // Notify the operator who created the task.
  if (task.createdByUserId !== portalCtx.userId) {
    await emitWorkflowNotification({
      orgId,
      recipientUserId: task.createdByUserId,
      type: NOTIFICATION_TYPES.ATHLETE_EVIDENCE_SUBMITTED,
      message: `Evidence submitted by athlete for task: ${task.title}`,
      linkedEntityType: "PortalTask",
      linkedEntityId: task.id,
      dedupeKey: `athlete.evidence.submitted:${documentId}`,
    });
  }

  return {
    documentId,
    storageKey,
    uploadUrl,
    expiresAt,
  };
}

// ─── Athlete: approveAthleteAction ───────────────────────────────────────────

/**
 * Athlete explicitly approves an APPROVAL_REQUIRED task.
 * Marks the task COMPLETE and emits portal.action.approved.
 */
export async function approveAthleteAction(
  orgId: string,
  taskId: string,
  dealId: string,
): Promise<PortalTaskRecord> {
  const portalCtx = await requireAthletePortalContext(orgId, dealId);

  const parsed = approveOrRejectSchema.safeParse({ taskId, dealId });
  if (!parsed.success) {
    throw new ValidationError("Invalid input", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }

  const task = await findPortalTask(parsed.data.taskId, orgId);
  if (!task) throw new NotFoundError("PortalTask", parsed.data.taskId);

  if (task.athleteId !== portalCtx.athleteId) {
    throw new ForbiddenError("You do not have access to this task.");
  }
  if (task.type !== "APPROVAL_REQUIRED") {
    throw new ValidationError("This task does not require athlete approval.");
  }
  if (task.status !== "PENDING") {
    throw new ValidationError(`Task is already ${task.status}.`);
  }

  const updated = await db.$transaction(async (tx) => {
    const completed = await updatePortalTaskComplete(parsed.data.taskId, orgId, tx);
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: portalCtx.userId },
      entityType: "PortalTask",
      entityId: task.id,
      action: "portal.action.approved",
      after: {
        athleteId: portalCtx.athleteId,
        dealId: parsed.data.dealId,
        taskId: task.id,
      },
    });
    return completed;
  });

  await createTimelineEvent({
    orgId,
    athleteId: portalCtx.athleteId,
    dealId: parsed.data.dealId,
    actorUserId: portalCtx.userId,
    eventType: "ACTION_APPROVED",
    note: `Approved: ${task.title}`,
    dedupeKey: `action.approved:${task.id}`,
  });

  if (task.createdByUserId !== portalCtx.userId) {
    await emitWorkflowNotification({
      orgId,
      recipientUserId: task.createdByUserId,
      type: NOTIFICATION_TYPES.ATHLETE_ACTION_APPROVED,
      message: `Athlete approved: ${task.title}`,
      linkedEntityType: "PortalTask",
      linkedEntityId: task.id,
      dedupeKey: `athlete.action.approved:${task.id}`,
    });
  }

  return toRecord(updated);
}

// ─── Operator: rejectAthleteSubmission ───────────────────────────────────────

/**
 * Operator rejects an athlete's evidence submission with a reason.
 * The task is set to REJECTED — athlete must re-submit if needed.
 * Emits: portal.evidence.rejected
 */
export async function rejectAthleteSubmission(
  orgId: string,
  taskId: string,
  dealId: string,
  rejectionReason: string,
): Promise<PortalTaskRecord> {
  const ctx = await requireOrgAccess(orgId, "portal:task:review");

  const parsed = rejectSubmissionSchema.safeParse({ taskId, dealId, rejectionReason });
  if (!parsed.success) {
    throw new ValidationError("Invalid input", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }

  const task = await findPortalTask(parsed.data.taskId, orgId);
  if (!task) throw new NotFoundError("PortalTask", parsed.data.taskId);

  if (task.status !== "PENDING") {
    throw new ValidationError(`Task is already ${task.status}.`);
  }

  const updated = await db.$transaction(async (tx) => {
    const rejected = await updatePortalTaskRejected(
      parsed.data.taskId,
      orgId,
      parsed.data.rejectionReason,
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "PortalTask",
      entityId: task.id,
      action: "portal.evidence.rejected",
      after: {
        dealId: parsed.data.dealId,
        taskId: task.id,
        rejectionReason: parsed.data.rejectionReason,
      },
    });
    return rejected;
  });

  await createTimelineEvent({
    orgId,
    athleteId: task.athleteId,
    dealId: parsed.data.dealId,
    actorUserId: ctx.user.userId,
    eventType: "SUBMISSION_REJECTED",
    note: `Submission rejected: ${parsed.data.rejectionReason}`,
    dedupeKey: `submission.rejected:${task.id}:${Date.now()}`,
  });

  // Notify the athlete if they have a portal account.
  const athleteRecord = await db.athlete.findFirst({
    where: { id: task.athleteId, organizationId: orgId },
    select: { portalUserId: true },
  });
  if (athleteRecord?.portalUserId) {
    await emitWorkflowNotification({
      orgId,
      recipientUserId: athleteRecord.portalUserId,
      type: NOTIFICATION_TYPES.ATHLETE_ACTION_REJECTED,
      message: `Your submission was rejected: ${parsed.data.rejectionReason}`,
      linkedEntityType: "PortalTask",
      linkedEntityId: task.id,
      dedupeKey: `athlete.action.rejected:${task.id}`,
    });
  }

  return toRecord(updated);
}

// ─── Operator: markTaskSatisfied ─────────────────────────────────────────────

/**
 * Operator marks a MISSING_EVIDENCE task as satisfied (COMPLETE).
 * Used when the operator manually verifies submitted evidence is acceptable.
 * Emits: portal.task.satisfied
 */
export async function markTaskSatisfied(
  orgId: string,
  taskId: string,
): Promise<PortalTaskRecord> {
  const ctx = await requireOrgAccess(orgId, "portal:task:review");

  const task = await findPortalTask(taskId, orgId);
  if (!task) throw new NotFoundError("PortalTask", taskId);

  if (task.status !== "PENDING") {
    throw new ValidationError(`Task is already ${task.status}.`);
  }

  const updated = await db.$transaction(async (tx) => {
    const completed = await updatePortalTaskComplete(taskId, orgId, tx);
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "PortalTask",
      entityId: taskId,
      action: "portal.task.satisfied",
      after: { taskId, dealId: task.dealId },
    });
    return completed;
  });

  return toRecord(updated);
}

/** @deprecated Use approveAthleteAction / markTaskSatisfied instead. */
export async function completeTask(
  taskId: string,
  orgId: string,
): Promise<PortalTaskRecord> {
  return markTaskSatisfied(orgId, taskId);
}

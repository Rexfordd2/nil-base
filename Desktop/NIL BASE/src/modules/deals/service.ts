/**
 * deals — public service functions.
 *
 * All functions:
 * - Call requireOrgAccess before any data access.
 * - Enforce named permissions (deal:create / deal:read / deal:update).
 * - Include organizationId in every query via the query layer.
 * - Emit an audit event after every state-changing operation.
 *
 * Gating: transitionDealStatus enforces review readiness via canMarkDealReady
 * and canSubmitDeal from @/modules/review. The review module is a one-way
 * dependency here (review does not import from deals).
 */
import { requireOrgAccess } from "@/lib/auth";
import { NotFoundError, ValidationError, InvalidTransitionError } from "@/lib/errors";
import { createAuditEvent } from "@/modules/audit";
import { appendTransactionalAudit, writeStrictAudit } from "@/modules/audit/transactional";
import { db } from "@/lib/database";
import { isValidTransitionWithConfig } from "@/modules/workflow";
import { getOrgConfig } from "@/modules/orgs";
import { canMarkDealReady, canSubmitDeal } from "@/modules/review";
import { computeCompleteness } from "@/lib/completeness";
import { createTimelineEvent } from "@/modules/timeline";
import { emitWorkflowNotification, NOTIFICATION_TYPES } from "@/modules/notifications";
import { recordMetricEvent } from "@/modules/analytics";
import {
  findDealsByAthlete,
  findDealById as queryDealById,
  insertDeal,
  updateDealRecord,
  insertDealParty,
  insertDeliverable,
  findDeliverableById,
  updateDeliverableRecord,
  insertDealRevision,
  getNextRevisionNumber,
  findDealRevisions,
} from "./queries";
import {
  createDealSchema,
  updateDealSchema,
  addDealPartySchema,
  addDeliverableSchema,
  updateDeliverableSchema,
  transitionStatusSchema,
} from "./validators";
import type {
  CreateDealInput,
  UpdateDealInput,
  AddDealPartyInput,
  AddDeliverableInput,
  UpdateDeliverableInput,
  DealSummary,
  DealDetail,
  DealPartyRecord,
  DeliverableRecord,
  RevisionRecord,
  CompletenessResult,
  DealStatus,
  DealCategory,
  CompensationStructure,
  DeliverableCompletionState,
  DealSourceTag,
  DealDocumentRecord,
} from "./types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toDealSummary(row: {
  id: string;
  organizationId: string;
  athleteId: string;
  title: string;
  category: string;
  status: string;
  sourceTag: string;
  counterpartyName: string | null;
  createdAt: Date;
  updatedAt: Date;
}): DealSummary {
  return {
    id: row.id,
    orgId: row.organizationId,
    athleteId: row.athleteId,
    title: row.title,
    category: row.category as DealCategory,
    status: row.status as DealStatus,
    sourceTag: row.sourceTag as DealSourceTag,
    counterpartyName: row.counterpartyName,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toDealDetail(row: NonNullable<Awaited<ReturnType<typeof queryDealById>>>): DealDetail {
  return {
    id: row.id,
    orgId: row.organizationId,
    athleteId: row.athleteId,
    title: row.title,
    category: row.category as DealCategory,
    status: row.status as DealStatus,
    sourceTag: row.sourceTag as DealSourceTag,
    counterpartyName: row.counterpartyName,
    counterpartyType: row.counterpartyType,
    compensationValue: row.compensationValue ? Number(row.compensationValue) : null,
    compensationStructure: row.compensationStructure as CompensationStructure | null,
    startDate: row.startDate,
    endDate: row.endDate,
    dueDate: row.dueDate,
    assignedReviewerId: row.assignedReviewerId,
    createdById: row.createdById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    parties: row.parties.map(
      (p): DealPartyRecord => ({
        id: p.id,
        name: p.name,
        role: p.role,
        email: p.email,
        phone: p.phone,
        notes: p.notes,
        createdAt: p.createdAt,
      }),
    ),
    deliverables: row.deliverables.map(
      (d): DeliverableRecord => ({
        id: d.id,
        title: d.title,
        dueDate: d.dueDate,
        completionState: d.completionState as DeliverableCompletionState,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      }),
    ),
    documents: row.documents.map(
      (doc): DealDocumentRecord => ({
        id: doc.id,
        filename: doc.filename,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        storageKey: doc.storageKey,
        extractionStatus: doc.extractionStatus,
        uploadedById: doc.uploadedById,
        createdAt: doc.createdAt,
      }),
    ),
  };
}

function buildSnapshot(deal: DealDetail): Record<string, unknown> {
  return {
    title: deal.title,
    category: deal.category,
    status: deal.status,
    sourceTag: deal.sourceTag,
    counterpartyName: deal.counterpartyName,
    counterpartyType: deal.counterpartyType,
    compensationValue: deal.compensationValue,
    compensationStructure: deal.compensationStructure,
    startDate: deal.startDate?.toISOString() ?? null,
    endDate: deal.endDate?.toISOString() ?? null,
    dueDate: deal.dueDate?.toISOString() ?? null,
    assignedReviewerId: deal.assignedReviewerId,
    partyCount: deal.parties.length,
    deliverableCount: deal.deliverables.length,
    documentCount: deal.documents.length,
    snapshotAt: new Date().toISOString(),
  };
}

// ─── createDeal ───────────────────────────────────────────────────────────────

export async function createDeal(input: CreateDealInput): Promise<DealSummary> {
  const ctx = await requireOrgAccess(input.orgId, "deal:create");

  const parsed = createDealSchema.safeParse({
    athleteId: input.athleteId,
    title: input.title,
    category: input.category,
    counterpartyName: input.counterpartyName,
    counterpartyType: input.counterpartyType,
    compensationValue: input.compensationValue,
    compensationStructure: input.compensationStructure,
    startDate: input.startDate,
    endDate: input.endDate,
    dueDate: input.dueDate,
    sourceTag: input.sourceTag,
  });

  if (!parsed.success) {
    throw new ValidationError(
      "Invalid deal data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const row = await db.$transaction(async (tx) => {
    const created = await insertDeal(
      {
        organizationId: input.orgId,
        athleteId: parsed.data.athleteId,
        title: parsed.data.title,
        category: parsed.data.category,
        status: "DRAFT",
        sourceTag: parsed.data.sourceTag,
        counterpartyName: parsed.data.counterpartyName,
        counterpartyType: parsed.data.counterpartyType ?? null,
        compensationValue: parsed.data.compensationValue ?? null,
        compensationStructure: parsed.data.compensationStructure ?? null,
        startDate: parsed.data.startDate ?? null,
        endDate: parsed.data.endDate ?? null,
        dueDate: parsed.data.dueDate ?? null,
        createdById: ctx.user.userId,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Deal",
      entityId: created.id,
      action: "deal.created",
      after: {
        title: created.title,
        category: created.category,
        status: created.status,
        counterpartyName: created.counterpartyName,
      },
    });
    return created;
  });

  await createTimelineEvent({
    orgId: input.orgId,
    athleteId: row.athleteId,
    dealId: row.id,
    actorUserId: ctx.user.userId,
    eventType: "DEAL_OPENED",
    note: `Deal opened: ${row.title}`,
    dedupeKey: `deal.opened:${row.id}`,
  });

  // Analytics: record INTAKE_STARTED once per deal.
  void recordMetricEvent(
    { orgId: input.orgId, dealId: row.id, eventType: "INTAKE_STARTED", occurredAt: row.createdAt },
    { onlyIfFirst: true },
  );

  return toDealSummary(row);
}

// ─── updateDeal ───────────────────────────────────────────────────────────────

export async function updateDeal(
  orgId: string,
  dealId: string,
  input: UpdateDealInput,
): Promise<DealDetail> {
  const ctx = await requireOrgAccess(orgId, "deal:update");

  const parsed = updateDealSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid deal update data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const existing = await queryDealById(dealId, orgId);
  if (!existing) {
    throw new NotFoundError("Deal", dealId);
  }

  const before = toDealDetail(existing);

  await db.$transaction(async (tx) => {
    const revisionNumber = await getNextRevisionNumber(dealId, orgId, tx);
    await insertDealRevision(
      {
        organizationId: orgId,
        dealId,
        revisionNumber,
        snapshotJson: buildSnapshot(before),
        changedById: ctx.user.userId,
        changeNote: parsed.data.changeNote ?? null,
      },
      tx,
    );

    const updatePayload: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) updatePayload.title = parsed.data.title;
    if (parsed.data.category !== undefined) updatePayload.category = parsed.data.category;
    if (parsed.data.counterpartyName !== undefined) updatePayload.counterpartyName = parsed.data.counterpartyName;
    if ("counterpartyType" in parsed.data) updatePayload.counterpartyType = parsed.data.counterpartyType;
    if ("compensationValue" in parsed.data) updatePayload.compensationValue = parsed.data.compensationValue;
    if ("compensationStructure" in parsed.data) updatePayload.compensationStructure = parsed.data.compensationStructure;
    if ("startDate" in parsed.data) updatePayload.startDate = parsed.data.startDate;
    if ("endDate" in parsed.data) updatePayload.endDate = parsed.data.endDate;
    if ("dueDate" in parsed.data) updatePayload.dueDate = parsed.data.dueDate;
    if (parsed.data.sourceTag !== undefined) updatePayload.sourceTag = parsed.data.sourceTag;
    if ("assignedReviewerId" in parsed.data) updatePayload.assignedReviewerId = parsed.data.assignedReviewerId;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await updateDealRecord(dealId, orgId, updatePayload as any, tx);

    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Deal",
      entityId: dealId,
      action: "deal.updated",
      before: { status: before.status, title: before.title },
      after: { title: parsed.data.title ?? before.title },
    });
  });

  const updated = await queryDealById(dealId, orgId);
  if (!updated) throw new NotFoundError("Deal", dealId);
  return toDealDetail(updated);
}

// ─── getDealById ──────────────────────────────────────────────────────────────

export async function getDealById(
  orgId: string,
  dealId: string,
): Promise<DealDetail | null> {
  await requireOrgAccess(orgId, "deal:read");

  const row = await queryDealById(dealId, orgId);
  if (!row) return null;
  return toDealDetail(row);
}

// ─── listDealsForAthlete ──────────────────────────────────────────────────────

export async function listDealsForAthlete(
  orgId: string,
  athleteId: string,
): Promise<DealSummary[]> {
  await requireOrgAccess(orgId, "deal:read");

  const rows = await findDealsByAthlete(orgId, athleteId);
  return rows.map(toDealSummary);
}

// ─── addDealParty ─────────────────────────────────────────────────────────────

export async function addDealParty(
  input: AddDealPartyInput,
): Promise<DealPartyRecord> {
  const ctx = await requireOrgAccess(input.orgId, "deal:update");

  const parsed = addDealPartySchema.safeParse({
    name: input.name,
    role: input.role,
    email: input.email,
    phone: input.phone,
    notes: input.notes,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid party data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const deal = await queryDealById(input.dealId, input.orgId);
  if (!deal) throw new NotFoundError("Deal", input.dealId);

  const row = await db.$transaction(async (tx) => {
    const created = await insertDealParty(
      {
        organizationId: input.orgId,
        dealId: input.dealId,
        name: parsed.data.name,
        role: parsed.data.role,
        email: parsed.data.email ?? null,
        phone: parsed.data.phone ?? null,
        notes: parsed.data.notes ?? null,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Deal",
      entityId: input.dealId,
      action: "deal.party.added",
      after: { partyName: created.name, role: created.role },
    });
    return created;
  });

  return {
    id: row.id,
    name: row.name,
    role: row.role,
    email: row.email,
    phone: row.phone,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

// ─── addDeliverable ───────────────────────────────────────────────────────────

export async function addDeliverable(
  input: AddDeliverableInput,
): Promise<DeliverableRecord> {
  const ctx = await requireOrgAccess(input.orgId, "deal:update");

  const parsed = addDeliverableSchema.safeParse({
    title: input.title,
    dueDate: input.dueDate,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid deliverable data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const deal = await queryDealById(input.dealId, input.orgId);
  if (!deal) throw new NotFoundError("Deal", input.dealId);

  const row = await db.$transaction(async (tx) => {
    const created = await insertDeliverable(
      {
        organizationId: input.orgId,
        dealId: input.dealId,
        title: parsed.data.title,
        dueDate: parsed.data.dueDate ?? null,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Deal",
      entityId: input.dealId,
      action: "deliverable.added",
      after: { deliverableTitle: created.title, dueDate: created.dueDate?.toISOString() ?? null },
    });
    return created;
  });

  return {
    id: row.id,
    title: row.title,
    dueDate: row.dueDate,
    completionState: row.completionState as DeliverableCompletionState,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// ─── updateDeliverable ────────────────────────────────────────────────────────

export async function updateDeliverable(
  orgId: string,
  deliverableId: string,
  input: UpdateDeliverableInput,
): Promise<DeliverableRecord> {
  const ctx = await requireOrgAccess(orgId, "deal:update");

  const parsed = updateDeliverableSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid deliverable update data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const existing = await findDeliverableById(deliverableId, orgId);
  if (!existing) throw new NotFoundError("Deliverable", deliverableId);

  const deliverableUpdate: Record<string, unknown> = {};
  if (parsed.data.title !== undefined) deliverableUpdate.title = parsed.data.title;
  if ("dueDate" in parsed.data) deliverableUpdate.dueDate = parsed.data.dueDate;
  if (parsed.data.completionState !== undefined) deliverableUpdate.completionState = parsed.data.completionState;

  const row = await db.$transaction(async (tx) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updated = await updateDeliverableRecord(deliverableId, orgId, deliverableUpdate as any, tx);
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Deal",
      entityId: existing.dealId,
      action: "deliverable.updated",
      before: { completionState: existing.completionState },
      after: { completionState: updated.completionState },
    });
    return updated;
  });

  return {
    id: row.id,
    title: row.title,
    dueDate: row.dueDate,
    completionState: row.completionState as DeliverableCompletionState,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// ─── runCompletenessCheck ─────────────────────────────────────────────────────

export async function runCompletenessCheck(
  orgId: string,
  dealId: string,
): Promise<CompletenessResult> {
  await requireOrgAccess(orgId, "deal:read");

  const row = await queryDealById(dealId, orgId);
  if (!row) throw new NotFoundError("Deal", dealId);

  const deal = toDealDetail(row);

  const result = computeCompleteness({
    counterpartyName: deal.counterpartyName,
    category: deal.category,
    compensationStructure: deal.compensationStructure,
    compensationValue: deal.compensationValue,
    startDate: deal.startDate,
    endDate: deal.endDate,
    dueDate: deal.dueDate,
    partyCount: deal.parties.length,
    deliverableCount: deal.deliverables.length,
    documentCount: deal.documents.length,
  });

  await createAuditEvent({
    orgId,
    entityType: "Deal",
    entityId: dealId,
    action: "deal.completeness.checked",
    after: {
      isComplete: result.isComplete,
      missingFields: result.missingFields,
    },
  });

  return result;
}

// ─── transitionDealStatus ─────────────────────────────────────────────────────

export async function transitionDealStatus(
  orgId: string,
  dealId: string,
  toStatus: DealStatus,
  changeNote?: string,
): Promise<DealSummary> {
  const ctx = await requireOrgAccess(orgId, "deal:update");

  const existing = await queryDealById(dealId, orgId);
  if (!existing) throw new NotFoundError("Deal", dealId);

  const fromStatus = existing.status as DealStatus;

  const parsed = transitionStatusSchema.safeParse({ toStatus, changeNote });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid transition data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  // Use org-level workflow template if available, otherwise system defaults.
  const orgConfig = await getOrgConfig(orgId).catch(() => null);
  const template = orgConfig?.workflowTemplate ?? null;
  if (!isValidTransitionWithConfig(fromStatus, toStatus, template)) {
    throw new InvalidTransitionError(fromStatus, toStatus);
  }

  // ── Review gating: enforce readiness and submission guards ────────────────

  if (toStatus === "READY") {
    const gate = await canMarkDealReady(orgId, dealId);
    if (!gate.allowed) {
      await writeStrictAudit({
        orgId,
        actor: { kind: "human", userId: ctx.user.userId },
        entityType: "Deal",
        entityId: dealId,
        action: "deal.ready.denied",
        metadata: { reasons: gate.reasons },
      });
      throw new InvalidTransitionError(
        fromStatus,
        toStatus,
        gate.reasons.join("; "),
      );
    }
  }

  if (toStatus === "SUBMITTED") {
    const gate = await canSubmitDeal(orgId, dealId);
    if (!gate.allowed) {
      await writeStrictAudit({
        orgId,
        actor: { kind: "human", userId: ctx.user.userId },
        entityType: "Deal",
        entityId: dealId,
        action: "deal.submission.denied",
        metadata: { reasons: gate.reasons },
      });
      throw new InvalidTransitionError(
        fromStatus,
        toStatus,
        gate.reasons.join("; "),
      );
    }
  }

  // ── Persist transition ────────────────────────────────────────────────────

  const deal = toDealDetail(existing);
  const snapshotJson = buildSnapshot(deal);
  const changeNoteValue = changeNote ?? `Status changed from ${fromStatus} to ${toStatus}`;

  const updated = await db.$transaction(async (tx) => {
    const latest = await tx.dealRevision.findFirst({
      where: { dealId, organizationId: orgId },
      orderBy: { revisionNumber: "desc" },
      select: { revisionNumber: true },
    });
    await tx.dealRevision.create({
      data: {
        organizationId: orgId,
        dealId,
        revisionNumber: (latest?.revisionNumber ?? 0) + 1,
        snapshotJson: snapshotJson as never,
        changedById: ctx.user.userId,
        changeNote: changeNoteValue,
      },
    });
    const row = await tx.deal.update({
      where: { organizationId_id: { organizationId: orgId, id: dealId } },
      data: { status: toStatus },
      select: {
        id: true,
        organizationId: true,
        athleteId: true,
        title: true,
        category: true,
        status: true,
        sourceTag: true,
        counterpartyName: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Deal",
      entityId: dealId,
      action: "deal.status.changed",
      before: { status: fromStatus },
      after: { status: toStatus },
    });
    return row;
  });

  // ── Timeline entry for every meaningful status transition ─────────────────

  const timelineEventType =
    toStatus === "SUBMITTED" ? "DEAL_SUBMITTED" :
    toStatus === "REVISED"   ? "DEAL_REVISED"   :
    toStatus === "CLOSED"    ? "DEAL_CLOSED"     :
    null;

  if (timelineEventType) {
    await createTimelineEvent({
      orgId,
      athleteId: existing.athleteId,
      dealId,
      actorUserId: ctx.user.userId,
      eventType: timelineEventType,
      note: `Deal status: ${fromStatus} → ${toStatus}`,
      dedupeKey: `deal.transition:${dealId}:${fromStatus}:${toStatus}:${Date.now()}`,
    });
  }

  // ── Analytics milestone events ────────────────────────────────────────────

  if (toStatus === "READY") {
    void recordMetricEvent(
      { orgId, dealId, eventType: "DEAL_REACHED_READY", occurredAt: new Date() },
      { onlyIfFirst: true },
    );
  }

  if (toStatus === "REVISED") {
    // Not onlyIfFirst — a deal may go through multiple revision cycles.
    void recordMetricEvent({
      orgId,
      dealId,
      eventType: "DEAL_REVISED_INTERNALLY",
      occurredAt: new Date(),
    });
  }

  // ── Notify relevant parties of status change ──────────────────────────────

  const message = `Deal "${existing.title}" moved to ${toStatus}.`;

  // Notify the assigned reviewer when deal enters REVIEW or NEEDS_INFO.
  if (existing.assignedReviewerId && (toStatus === "REVIEW" || toStatus === "NEEDS_INFO")) {
    await emitWorkflowNotification({
      orgId,
      recipientUserId: existing.assignedReviewerId,
      type: NOTIFICATION_TYPES.DEAL_STATUS_CHANGED,
      message,
      linkedEntityType: "Deal",
      linkedEntityId: dealId,
      dedupeKey: `deal.status.changed:${dealId}:${toStatus}:reviewer`,
    });
  }

  // Notify the deal creator when deal advances to READY, SUBMITTED, or CLOSED.
  if (
    existing.createdById !== ctx.user.userId &&
    (toStatus === "READY" || toStatus === "SUBMITTED" || toStatus === "CLOSED")
  ) {
    await emitWorkflowNotification({
      orgId,
      recipientUserId: existing.createdById,
      type: NOTIFICATION_TYPES.DEAL_STATUS_CHANGED,
      message,
      linkedEntityType: "Deal",
      linkedEntityId: dealId,
      dedupeKey: `deal.status.changed:${dealId}:${toStatus}:creator`,
    });
  }

  return toDealSummary(updated);
}

// ─── listDealRevisionHistory ──────────────────────────────────────────────────

export async function listDealRevisionHistory(
  orgId: string,
  dealId: string,
): Promise<RevisionRecord[]> {
  await requireOrgAccess(orgId, "deal:read");

  const deal = await queryDealById(dealId, orgId);
  if (!deal) throw new NotFoundError("Deal", dealId);

  const rows = await findDealRevisions(dealId, orgId);
  return rows.map((r): RevisionRecord => ({
    id: r.id,
    revisionNumber: r.revisionNumber,
    snapshotJson: r.snapshotJson as Record<string, unknown>,
    changedById: r.changedById,
    changeNote: r.changeNote,
    createdAt: r.createdAt,
  }));
}

// ─── createRevisionSnapshot (explicit API kept for revision cycle) ────────────

export async function createRevisionSnapshot(
  orgId: string,
  dealId: string,
  changedByUserId: string,
  changeNote?: string,
): Promise<RevisionRecord> {
  await requireOrgAccess(orgId, "deal:update");

  const row = await queryDealById(dealId, orgId);
  if (!row) throw new NotFoundError("Deal", dealId);

  const deal = toDealDetail(row);
  const revision = await db.$transaction(async (tx) => {
    const revisionNumber = await getNextRevisionNumber(dealId, orgId, tx);
    const created = await insertDealRevision(
      {
        organizationId: orgId,
        dealId,
        revisionNumber,
        snapshotJson: buildSnapshot(deal),
        changedById: changedByUserId,
        changeNote: changeNote ?? null,
      },
      tx,
    );
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: changedByUserId },
      entityType: "Deal",
      entityId: dealId,
      action: "deal.revision.created",
      after: { revisionNumber },
    });
    return created;
  });

  return {
    id: revision.id,
    revisionNumber: revision.revisionNumber,
    snapshotJson: revision.snapshotJson as Record<string, unknown>,
    changedById: revision.changedById,
    changeNote: revision.changeNote,
    createdAt: revision.createdAt,
  };
}

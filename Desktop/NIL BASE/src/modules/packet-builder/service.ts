/**
 * packet-builder — public service functions.
 *
 * All functions:
 * - Call requireOrgAccess before any data access.
 * - Enforce named permissions (packet:generate / deal:read).
 * - Include organizationId in every query via the query layer.
 * - Emit audit events for packet lifecycle actions.
 * - Generate packet content deterministically from system-of-record data only.
 *   No AI text is generated here; that is a Phase 4 concern.
 *
 * Versioning rules:
 * - First packet for a deal starts at version 1.
 * - Each call to generatePacket (or regeneratePacket) when a packet already
 *   exists creates version N+1 and preserves all prior versions.
 */
import { requireOrgAccess } from "@/lib/auth";
import { recordMetricEvent } from "@/modules/analytics";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { appendTransactionalAudit, writeStrictAudit } from "@/modules/audit/transactional";
import { db } from "@/lib/database";
import { createTimelineEvent } from "@/modules/timeline";
import { emitWorkflowNotification, NOTIFICATION_TYPES } from "@/modules/notifications";
import { computeCompleteness } from "@/lib/completeness";
import { JOB_NAMES, insertOutboxEvent, scheduleOutboxDispatch, OUTBOX_EVENT_KEYS } from "@/lib/jobs";
import {
  findPacketById,
  findLatestPacketForDeal as queryLatestPacket,
  findPacketsByDeal,
  countPacketsForDeal,
  getNextPacketVersion,
  updatePacketExported,
  findDealForPacket,
  findAthleteForPacket,
} from "./queries";
import {
  generatePacketSchema,
  getPacketSchema,
  listPacketsSchema,
  markPacketExportedSchema,
} from "./validators";
import type {
  GeneratePacketInput,
  GetPacketInput,
  ListPacketsInput,
  MarkPacketExportedInput,
  PacketRecord,
  PacketSummary,
  PacketSummaryJson,
  EvidenceChecklist,
  EvidenceChecklistItem,
  PacketManifest,
  CanGenerateResult,
} from "./types";
import { COMPLETENESS_ISSUE_LABELS } from "@/lib/completeness";

// ─── Helpers ──────────────────────────────────────────────────────────────────

type DealRow = NonNullable<Awaited<ReturnType<typeof findDealForPacket>>>;
type AthleteRow = NonNullable<Awaited<ReturnType<typeof findAthleteForPacket>>>;

/**
 * Safely converts a Prisma Decimal (or any numeric-ish value) to a JS number.
 * Prisma returns Decimal objects whose .toNumber() method must be called
 * explicitly — Number(decimal) returns NaN.
 */
function toNumber(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") return val;
  if (
    typeof val === "object" &&
    val !== null &&
    typeof (val as Record<string, unknown>).toNumber === "function"
  ) {
    return (val as { toNumber: () => number }).toNumber();
  }
  const n = Number(val);
  return isNaN(n) ? null : n;
}

function toPacketRecord(
  row: NonNullable<Awaited<ReturnType<typeof queryLatestPacket>>>,
): PacketRecord {
  const ids = Array.isArray(row.includedDocumentIds)
    ? (row.includedDocumentIds as string[])
    : [];
  const r = row as typeof row & { summaryAiGenerated?: boolean };
  return {
    id: r.id,
    dealId: r.dealId,
    orgId: r.organizationId,
    version: r.version,
    summaryJson: r.summaryJson as PacketSummaryJson | null,
    evidenceChecklistJson: r.evidenceChecklistJson as EvidenceChecklist | null,
    manifestJson: r.manifestJson as PacketManifest | null,
    includedDocumentIds: ids,
    dealRevisionNumber: r.dealRevisionNumber,
    generatedById: r.generatedById,
    exportedAt: r.exportedAt,
    exportedByUserId: r.exportedByUserId,
    narrativeSummary: r.summary ?? null,
    narrativeSummaryAiGenerated: r.summaryAiGenerated ?? false,
    createdAt: r.createdAt,
  };
}

// ─── buildPacketSummary ───────────────────────────────────────────────────────

/**
 * Deterministically assembles a structured packet summary from deal + athlete
 * data. No AI text. Purely constructed from system-of-record fields.
 */
export function buildPacketSummary(
  deal: DealRow,
  athlete: AthleteRow,
): PacketSummaryJson {
  const currentSchool =
    athlete.schoolHistories.length > 0
      ? athlete.schoolHistories[0]!.institution
      : null;

  const issues = deal.riskIssues.map((i) => ({
    id: i.id,
    type: i.type,
    severity: i.severity as string,
    status: i.status as string,
    note: i.note,
    resolutionNote: i.resolutionNote,
  }));

  const openIssues = issues.filter((i) => i.status === "OPEN" || i.status === "NEEDS_REVIEW");
  const resolvedIssues = issues.filter((i) => i.status === "RESOLVED");
  const dismissedIssues = issues.filter((i) => i.status === "DISMISSED");

  const currentRevisionNumber =
    deal.revisions.length > 0 ? deal.revisions[0]!.revisionNumber : null;

  return {
    athlete: {
      athleteId: athlete.id,
      fullName: `${athlete.firstName} ${athlete.lastName}`,
      sport: athlete.sport,
      position: athlete.position,
      eligibilityStatus: athlete.eligibilityStatus as string,
      currentSchool,
    },
    deal: {
      dealId: deal.id,
      title: deal.title,
      category: deal.category as string,
      counterpartyName: deal.counterpartyName,
      counterpartyType: deal.counterpartyType,
      compensationValue: toNumber(deal.compensationValue),
      compensationStructure: deal.compensationStructure as string | null,
      startDate: deal.startDate?.toISOString() ?? null,
      endDate: deal.endDate?.toISOString() ?? null,
      dueDate: deal.dueDate?.toISOString() ?? null,
      sourceTag: deal.sourceTag as string,
      status: deal.status as string,
      assignedReviewerId: deal.assignedReviewerId,
      dealRevisionNumber: currentRevisionNumber,
    },
    deliverables: deal.deliverables.map((d) => ({
      id: d.id,
      title: d.title,
      dueDate: d.dueDate?.toISOString() ?? null,
      completionState: d.completionState as string,
    })),
    reviewerContext: {
      assignedReviewerId: deal.assignedReviewerId,
      openIssueCount: openIssues.length,
      resolvedIssueCount: resolvedIssues.length,
      dismissedIssueCount: dismissedIssues.length,
    },
    issues,
    generatedAt: new Date().toISOString(),
  };
}

// ─── buildEvidenceChecklist ───────────────────────────────────────────────────

/**
 * Derives a structured evidence checklist from completeness results, deliverable
 * states, document list, and open risk issues.
 *
 * Blocking = completeness failures + open HIGH/CRITICAL issues.
 * Missing = completeness failures that are not HIGH/CRITICAL + LOW/MEDIUM open issues.
 * Present = completeness fields satisfied + resolved/dismissed issues.
 * FollowUps = open issue notes/next-step instructions.
 */
export function buildEvidenceChecklist(deal: DealRow): EvidenceChecklist {
  const completeness = computeCompleteness({
    counterpartyName: deal.counterpartyName,
    category: deal.category as string,
    compensationStructure: deal.compensationStructure as string | null,
    compensationValue: toNumber(deal.compensationValue),
    startDate: deal.startDate,
    endDate: deal.endDate,
    dueDate: deal.dueDate,
    partyCount: deal._count.parties,
    deliverableCount: deal.deliverables.length,
    documentCount: deal.documents.length,
  });

  const present: EvidenceChecklistItem[] = [];
  const missing: EvidenceChecklistItem[] = [];
  const blocking: EvidenceChecklistItem[] = [];
  const followUps: EvidenceChecklist["followUps"] = [];

  // ── Completeness fields ───────────────────────────────────────────────────

  const allCodes = [
    "MISSING_COUNTERPARTY",
    "MISSING_CATEGORY",
    "MISSING_COMPENSATION_VALUE",
    "MISSING_DATE",
    "MISSING_DELIVERABLES",
    "MISSING_DOCUMENTS",
  ] as const;

  for (const code of allCodes) {
    if (completeness.missingFields.includes(code)) {
      blocking.push({
        code,
        label: COMPLETENESS_ISSUE_LABELS[code],
        detail: null,
      });
    } else {
      present.push({
        code,
        label: COMPLETENESS_ISSUE_LABELS[code],
        detail: null,
      });
    }
  }

  // ── Documents ─────────────────────────────────────────────────────────────

  if (deal.documents.length > 0) {
    present.push({
      code: "DOCUMENTS_ATTACHED",
      label: `${deal.documents.length} document${deal.documents.length === 1 ? "" : "s"} attached`,
      detail: deal.documents.map((d) => d.filename).join(", "),
    });
  }

  // ── Risk issues → blocking + follow-ups ──────────────────────────────────

  for (const issue of deal.riskIssues) {
    const status = issue.status as string;
    const severity = issue.severity as string;
    const isActive = status === "OPEN" || status === "NEEDS_REVIEW";

    if (isActive && (severity === "HIGH" || severity === "CRITICAL")) {
      blocking.push({
        code: `ISSUE_${issue.id}`,
        label: `${severity} risk: ${issue.type}`,
        detail: issue.note ?? null,
      });
      if (issue.note) {
        followUps.push({
          code: `ISSUE_${issue.id}`,
          label: `${severity} risk: ${issue.type}`,
          detail: issue.note,
          issueId: issue.id,
          severity,
        });
      }
    } else if (isActive && (severity === "LOW" || severity === "MEDIUM")) {
      missing.push({
        code: `ISSUE_${issue.id}`,
        label: `${severity} risk: ${issue.type}`,
        detail: issue.note ?? null,
      });
      if (issue.note) {
        followUps.push({
          code: `ISSUE_${issue.id}`,
          label: `${severity} risk: ${issue.type}`,
          detail: issue.note,
          issueId: issue.id,
          severity,
        });
      }
    } else if (status === "RESOLVED" || status === "DISMISSED") {
      present.push({
        code: `ISSUE_${issue.id}`,
        label: `${status === "RESOLVED" ? "Resolved" : "Dismissed"}: ${issue.type}`,
        detail: issue.resolutionNote ?? null,
      });
    }
  }

  return {
    present,
    missing,
    blocking,
    followUps,
    isReady: blocking.length === 0,
  };
}

// ─── buildPacketManifest ──────────────────────────────────────────────────────

/** Freezes the current document list as a manifest snapshot. */
export function buildPacketManifest(deal: DealRow): PacketManifest {
  return {
    documents: deal.documents.map((doc) => ({
      id: doc.id,
      filename: doc.filename,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      uploadedAt: doc.createdAt.toISOString(),
      extractionStatus: doc.extractionStatus as string,
    })),
    totalCount: deal.documents.length,
    snapshotAt: new Date().toISOString(),
  };
}

// ─── canGeneratePacket ────────────────────────────────────────────────────────

/**
 * Returns whether a packet can be generated from the current deal state.
 * Does NOT perform an auth check — callers must check permissions separately.
 *
 * Denial reasons are structured so the UI can render them without guessing.
 */
export async function canGeneratePacket(
  orgId: string,
  dealId: string,
): Promise<CanGenerateResult> {
  const deal = await findDealForPacket(dealId, orgId);
  if (!deal) {
    return { allowed: false, reasons: ["Deal not found."] };
  }

  const reasons: string[] = [];

  const athlete = await findAthleteForPacket(deal.athleteId, orgId);
  if (!athlete) {
    reasons.push("Athlete record linked to this deal could not be found.");
  }

  if (deal.documents.length === 0) {
    reasons.push("At least one supporting document must be attached before generating a packet.");
  }

  const openHighCritical = deal.riskIssues.filter(
    (i) =>
      (i.status === "OPEN" || i.status === "NEEDS_REVIEW") &&
      (i.severity === "HIGH" || i.severity === "CRITICAL"),
  );
  if (openHighCritical.length > 0) {
    reasons.push(
      `${openHighCritical.length} open HIGH or CRITICAL risk issue${openHighCritical.length === 1 ? "" : "s"} must be resolved or dismissed before generating a packet.`,
    );
  }

  return reasons.length === 0
    ? { allowed: true }
    : { allowed: false, reasons };
}

// ─── generatePacket ───────────────────────────────────────────────────────────

/**
 * Generates a new packet (version 1) or increments the version if one already
 * exists. All prior packet versions are preserved.
 *
 * Requires: packet:generate permission.
 * Emits: packet.generated or packet.regenerated.
 * On denial: emits packet.generation.denied and throws ValidationError.
 */
export async function generatePacket(
  input: GeneratePacketInput,
): Promise<PacketRecord> {
  const ctx = await requireOrgAccess(input.orgId, "packet:generate");

  const parsed = generatePacketSchema.safeParse({ dealId: input.dealId });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid packet generation input",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const gate = await canGeneratePacket(input.orgId, parsed.data.dealId);
  if (!gate.allowed) {
    await writeStrictAudit({
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Packet",
      entityId: parsed.data.dealId,
      action: "packet.generation.denied",
      metadata: { dealId: parsed.data.dealId, reasons: gate.reasons },
    });
    throw new ValidationError(
      `Packet generation denied: ${gate.reasons.join("; ")}`,
    );
  }

  const deal = await findDealForPacket(parsed.data.dealId, input.orgId);
  if (!deal) throw new NotFoundError("Deal", parsed.data.dealId);

  const athlete = await findAthleteForPacket(deal.athleteId, input.orgId);
  if (!athlete) throw new NotFoundError("Athlete", deal.athleteId);

  const existingCount = await countPacketsForDeal(parsed.data.dealId, input.orgId);
  const isRegeneration = existingCount > 0;

  const version = await getNextPacketVersion(parsed.data.dealId, input.orgId);
  const summaryJson = buildPacketSummary(deal, athlete);
  const evidenceChecklistJson = buildEvidenceChecklist(deal);
  const manifestJson = buildPacketManifest(deal);
  const includedDocumentIds = deal.documents.map((d) => d.id);
  const currentRevisionNumber =
    deal.revisions.length > 0 ? deal.revisions[0]!.revisionNumber : null;

  const row = await db.$transaction(async (tx) => {
    const created = await tx.packet.create({
      data: {
        organizationId: input.orgId,
        dealId: parsed.data.dealId,
        version,
        summaryJson: summaryJson as never,
        evidenceChecklistJson: evidenceChecklistJson as never,
        manifestJson: manifestJson as never,
        includedDocumentIds: includedDocumentIds as never,
        dealRevisionNumber: currentRevisionNumber,
        generatedById: ctx.user.userId,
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
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Packet",
      entityId: created.id,
      action: isRegeneration ? "packet.regenerated" : "packet.generated",
      after: {
        dealId: parsed.data.dealId,
        version,
        includedDocumentCount: includedDocumentIds.length,
        dealRevisionNumber: currentRevisionNumber,
        evidenceIsReady: evidenceChecklistJson.isReady,
      },
    });
    await insertOutboxEvent(tx, {
      organizationId: input.orgId,
      eventKey: OUTBOX_EVENT_KEYS.packetAiSummary(created.id),
      jobName: JOB_NAMES.PACKET_AI_SUMMARY,
      payload: {
        packetId: created.id,
        dealId: parsed.data.dealId,
        orgId: input.orgId,
      },
    });
    return created;
  });

  await createTimelineEvent({
    orgId: input.orgId,
    athleteId: athlete.id,
    dealId: parsed.data.dealId,
    actorUserId: ctx.user.userId,
    eventType: "PACKET_GENERATED",
    note: `Packet v${version} generated (${includedDocumentIds.length} document${includedDocumentIds.length === 1 ? "" : "s"})`,
    dedupeKey: `packet.generated:${row.id}`,
  });

  // Notify the deal creator (if different from the packet generator).
  if (deal.createdById !== ctx.user.userId) {
    await emitWorkflowNotification({
      orgId: input.orgId,
      recipientUserId: deal.createdById,
      type: NOTIFICATION_TYPES.PACKET_GENERATED,
      message: `Packet v${version} has been generated for "${deal.title}".`,
      linkedEntityType: "Packet",
      linkedEntityId: row.id,
      dedupeKey: `packet.generated.notify:${row.id}:${deal.createdById}`,
    });
  }

  // Dispatch AI summary drafting after the packet, audit, and outbox row commit.
  scheduleOutboxDispatch();

  // Analytics: PACKET_FIRST_GENERATED recorded once per deal.
  void recordMetricEvent(
    { orgId: input.orgId, dealId: parsed.data.dealId, eventType: "PACKET_FIRST_GENERATED", occurredAt: new Date() },
    { onlyIfFirst: true },
  );

  return toPacketRecord(row);
}

// ─── regeneratePacket ─────────────────────────────────────────────────────────

/**
 * Alias for generatePacket for explicit call-site clarity when creating
 * a new version after a deal revision cycle.
 */
export async function regeneratePacket(
  input: GeneratePacketInput,
): Promise<PacketRecord> {
  return generatePacket(input);
}

// ─── getPacketById ────────────────────────────────────────────────────────────

export async function getPacketById(input: GetPacketInput): Promise<PacketRecord> {
  await requireOrgAccess(input.orgId, "deal:read");

  const parsed = getPacketSchema.safeParse({ packetId: input.packetId });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid packet ID",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const row = await findPacketById(parsed.data.packetId, input.orgId);
  if (!row) throw new NotFoundError("Packet", parsed.data.packetId);

  return toPacketRecord(row);
}

// ─── getLatestPacketForDeal ───────────────────────────────────────────────────

export async function getLatestPacketForDeal(
  orgId: string,
  dealId: string,
): Promise<PacketRecord | null> {
  await requireOrgAccess(orgId, "deal:read");

  const parsed = listPacketsSchema.safeParse({ dealId });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid deal ID",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const row = await queryLatestPacket(parsed.data.dealId, orgId);
  if (!row) return null;

  return toPacketRecord(row);
}

// ─── listPacketsForDeal ───────────────────────────────────────────────────────

export async function listPacketsForDeal(
  input: ListPacketsInput,
): Promise<PacketRecord[]> {
  await requireOrgAccess(input.orgId, "deal:read");

  const parsed = listPacketsSchema.safeParse({ dealId: input.dealId });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid deal ID",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const rows = await findPacketsByDeal(parsed.data.dealId, input.orgId);
  return rows.map(toPacketRecord);
}

// ─── markPacketExported ───────────────────────────────────────────────────────

/**
 * Records that a packet has been exported (e.g. downloaded as a file).
 * Sets exportedAt and exportedByUserId on the packet row.
 * Emits: packet.exported
 */
export async function markPacketExported(
  input: MarkPacketExportedInput,
): Promise<void> {
  const ctx = await requireOrgAccess(input.orgId, "packet:generate");

  const parsed = markPacketExportedSchema.safeParse({ packetId: input.packetId });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid packet ID",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const existing = await findPacketById(parsed.data.packetId, input.orgId);
  if (!existing) throw new NotFoundError("Packet", parsed.data.packetId);

  await db.$transaction(async (tx) => {
    await updatePacketExported(parsed.data.packetId, input.orgId, ctx.user.userId, tx);
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "Packet",
      entityId: parsed.data.packetId,
      action: "packet.exported",
      after: {
        dealId: existing.dealId,
        version: existing.version,
        exportedByUserId: ctx.user.userId,
      },
    });
  });
}

// ─── hasPacketForDeal ─────────────────────────────────────────────────────────

/**
 * Returns true if at least one packet exists for this deal.
 * Used by review/service.ts for submission gating without requiring a full read.
 */
export async function hasPacketForDeal(
  orgId: string,
  dealId: string,
): Promise<boolean> {
  const count = await countPacketsForDeal(dealId, orgId);
  return count > 0;
}

// ─── Legacy compat ────────────────────────────────────────────────────────────

/**
 * @deprecated Use getLatestPacketForDeal instead.
 */
export async function getLatestPacket(
  dealId: string,
  orgId: string,
): Promise<PacketSummary | null> {
  const record = await getLatestPacketForDeal(orgId, dealId);
  if (!record) return null;
  return {
    id: record.id,
    dealId: record.dealId,
    orgId: record.orgId,
    version: record.version,
    generatedSummary: null,
    summaryAiGenerated: false,
    includedDocumentIds: record.includedDocumentIds,
    exportArtifactId: null,
    createdAt: record.createdAt,
  };
}

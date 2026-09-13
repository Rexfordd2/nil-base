import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/database";
import { InvalidTransitionError, NotFoundError, ValidationError } from "@/lib/errors";
import { appendTransactionalAudit } from "@/modules/audit/transactional";
import { createAlumniDealDraft } from "@/modules/deals/alumni-intake";
import { requireNetworkAccess } from "./access";
import { isNilKind, nextStatuses, LANE_KINDS } from "./catalog";
import { findNetworkOpportunity, networkTransaction, readNetworkDirectory } from "./queries";
import {
  activitySchema,
  filterSchema,
  givingVerificationSchema,
  handoffSchema,
  idSchema,
  opportunitySchema,
  programSchema,
  supporterSchema,
  transitionSchema,
} from "./validators";

function parsed<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new ValidationError(result.error.issues.map((i) => i.message).join(" "));
  return result.data;
}

export async function getDirectory(orgId: string) {
  await requireNetworkAccess(orgId, "read");
  return readNetworkDirectory(orgId);
}

export async function getOpportunities(orgId: string, filters: unknown = {}) {
  await requireNetworkAccess(orgId, "read");
  const f = parsed(filterSchema, filters);
  const where: Prisma.AlumniOpportunityWhereInput = {
    organizationId: orgId,
    supporter: { archivedAt: null },
    ...(f.programId ? { programId: f.programId } : {}),
    ...(f.lane ? { AND: [{ kind: { in: [...LANE_KINDS[f.lane]] } }] } : {}),
    ...(f.kind ? { kind: f.kind } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.q
      ? {
          OR: [
            { title: { contains: f.q, mode: "insensitive" } },
            { description: { contains: f.q, mode: "insensitive" } },
            { supporter: { name: { contains: f.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [opportunities, total] = await Promise.all([
    db.alumniOpportunity.findMany({
      where,
      include: { program: true, supporter: { select: { name: true, company: true } } },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      take: 30,
      skip: (f.page - 1) * 30,
    }),
    db.alumniOpportunity.count({ where }),
  ]);
  return { opportunities, total, page: f.page };
}

export async function getOpportunity(orgId: string, id: string) {
  await requireNetworkAccess(orgId, "read");
  parsed(idSchema, id);
  const opportunity = await findNetworkOpportunity(db, orgId, id);
  const activities = await db.alumniActivity.findMany({
    where: { organizationId: orgId, opportunityId: id },
    include: { participant: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return { opportunity, activities };
}

export async function createProgram(orgId: string, input: unknown) {
  const ctx = await requireNetworkAccess(orgId, "manage");
  const v = parsed(programSchema, input);
  return networkTransaction(ctx, "manage", async (tx) => {
    const row = await tx.alumniProgram.create({
      data: {
        organizationId: orgId,
        name: v.name,
        institution: v.institution,
        sport: v.sport,
        jurisdiction: v.jurisdiction,
        level: v.level,
        givingUrl: v.givingUrl ?? null,
        recipientName: v.recipientName ?? null,
        createdById: ctx.user.userId,
      },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniProgram",
      entityId: row.id,
      action: "alumni.program.created",
      after: { level: row.level },
    });
    return { id: row.id };
  });
}

export async function verifyGivingDestination(orgId: string, programId: string, input: unknown) {
  const ctx = await requireNetworkAccess(orgId, "review");
  parsed(idSchema, programId);
  const v = parsed(givingVerificationSchema, input);
  return networkTransaction(ctx, "review", async (tx) => {
    const before = await tx.alumniProgram.findFirst({
      where: { id: programId, organizationId: orgId },
    });
    if (!before) throw new NotFoundError("Program");
    await tx.alumniProgram.update({
      where: { organizationId_id: { organizationId: orgId, id: programId } },
      data: {
        givingUrl: v.givingUrl,
        recipientName: v.recipientName,
        givingEvidence: v.evidence,
        givingVerifiedAt: new Date(),
        givingVerifiedById: ctx.user.userId,
      },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniProgram",
      entityId: programId,
      action: "alumni.giving_destination.verified",
      before: { givingUrl: before.givingUrl },
      after: { givingUrl: v.givingUrl, recipientName: v.recipientName },
      metadata: { evidence: v.evidence },
    });
    return { id: programId };
  });
}

export async function createSupporter(orgId: string, input: unknown) {
  const ctx = await requireNetworkAccess(orgId, "manage");
  const v = parsed(supporterSchema, input);
  return networkTransaction(ctx, "manage", async (tx) => {
    const count = await tx.alumniProgram.count({
      where: { organizationId: orgId, id: { in: v.preferredProgramIds } },
    });
    if (count !== v.preferredProgramIds.length) throw new NotFoundError("Selected program");
    const row = await tx.alumniSupporter.create({
      data: {
        organizationId: orgId,
        name: v.name,
        email: v.email.toLowerCase(),
        kind: v.kind,
        company: v.company ?? null,
        expertise: v.expertise ?? null,
        relationshipNotes: v.relationshipNotes,
        consentNote: v.consentNote,
        adultAttestedAt: new Date(),
        createdById: ctx.user.userId,
      },
    });
    await tx.alumniPreference.createMany({
      data: v.preferredProgramIds.map((programId) => ({
        organizationId: orgId,
        supporterId: row.id,
        programId,
      })),
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniSupporter",
      entityId: row.id,
      action: "alumni.supporter.created",
      after: {
        kind: row.kind,
        consentRecorded: true,
        adultAttested: true,
        programCount: v.preferredProgramIds.length,
      },
    });
    return { id: row.id };
  });
}

export async function archiveSupporter(orgId: string, supporterId: string, note: string) {
  const ctx = await requireNetworkAccess(orgId, "manage");
  parsed(idSchema, supporterId);
  parsed(z.string().trim().min(5).max(1500), note);
  return networkTransaction(ctx, "manage", async (tx) => {
    const row = await tx.alumniSupporter.findFirst({
      where: { organizationId: orgId, id: supporterId },
    });
    if (!row) throw new NotFoundError("Supporter");
    if (row.archivedAt) return { id: row.id };
    await tx.alumniSupporter.update({
      where: { organizationId_id: { organizationId: orgId, id: row.id } },
      data: { archivedAt: new Date(), version: { increment: 1 } },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniSupporter",
      entityId: row.id,
      action: "alumni.supporter.archived",
      after: { availableForIntroductions: false },
      metadata: { note },
    });
    return { id: row.id };
  });
}

export async function createOpportunity(orgId: string, input: unknown) {
  const ctx = await requireNetworkAccess(orgId, "manage");
  const v = parsed(opportunitySchema, input);
  return networkTransaction(ctx, "manage", async (tx) => {
    const [program, supporter] = await Promise.all([
      tx.alumniProgram.findFirst({ where: { id: v.programId, organizationId: orgId } }),
      tx.alumniSupporter.findFirst({
        where: { id: v.supporterId, organizationId: orgId, archivedAt: null },
      }),
    ]);
    if (!program || !supporter) throw new NotFoundError("Program or supporter");
    if (!supporter.adultAttestedAt)
      throw new ValidationError(
        "Update the contact and record adult consent before coordinating an offer.",
      );
    const row = await tx.alumniOpportunity.create({
      data: {
        organizationId: orgId,
        programId: v.programId,
        supporterId: v.supporterId,
        kind: v.kind,
        audience: v.audience,
        title: v.title,
        description: v.description,
        location: v.location ?? null,
        compensationCents: v.compensationCents ?? null,
        compensationBasis: v.compensationBasis ?? null,
        externalUrl: v.externalUrl ?? null,
        businessPurpose: v.businessPurpose ?? null,
        deliverables: v.deliverables ?? null,
        createdById: ctx.user.userId,
      },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniOpportunity",
      entityId: row.id,
      action: "alumni.opportunity.created",
      after: {
        kind: row.kind,
        status: row.status,
        programId: row.programId,
        supporterId: row.supporterId,
      },
    });
    return { id: row.id };
  });
}

export async function transitionOpportunity(orgId: string, input: unknown) {
  const v = parsed(transitionSchema, input);
  const permission = v.status === "READY" || v.status === "NEEDS_INFO" ? "review" : "manage";
  const ctx = await requireNetworkAccess(orgId, permission);
  return networkTransaction(ctx, permission, async (tx) => {
    const row = await findNetworkOpportunity(tx, orgId, v.id);
    if (row.version !== v.version)
      throw new ValidationError("This opportunity changed. Refresh before reviewing it.");
    if (!nextStatuses(row.status).includes(v.status))
      throw new InvalidTransitionError(row.status, v.status);
    if (v.status === "READY") {
      if (!v.checklistConfirmed || !v.policyReference)
        throw new ValidationError(
          "Confirm the checklist and record the applicable policy or program approval, including its date.",
        );
      if (row.supporter.archivedAt) throw new ValidationError("This supporter is archived.");
      if (!row.supporter.adultAttestedAt)
        throw new ValidationError("Record adult consent for this contact before marking ready.");
      if (row.audience === "MINORS_OR_PROSPECTS")
        throw new ValidationError(
          "Minor and prospective-athlete coordination is outside this pilot. Keep the offer in review.",
        );
      if (isNilKind(row.kind) && ["HIGH_SCHOOL", "YOUTH"].includes(row.program.level))
        throw new ValidationError(
          "School-linked youth NIL offers need a separate approved workflow and cannot advance in this pilot.",
        );
      if (row.kind === "PROGRAM_GIFT" && (!row.program.givingVerifiedAt || !row.program.givingUrl))
        throw new ValidationError("Verify the program's giving destination first.");
    }
    const update = await tx.alumniOpportunity.updateMany({
      where: { id: row.id, organizationId: orgId, version: v.version },
      data: {
        status: v.status,
        version: { increment: 1 },
        reviewNote: v.note,
        policyReference: v.status === "READY" ? (v.policyReference ?? null) : null,
        reviewedAt: v.status === "READY" ? new Date() : null,
        reviewedById: v.status === "READY" ? ctx.user.userId : null,
      },
    });
    if (update.count !== 1)
      throw new ValidationError("This opportunity changed. Refresh and try again.");
    await tx.alumniActivity.create({
      data: {
        organizationId: orgId,
        opportunityId: row.id,
        actorUserId: ctx.user.userId,
        kind: "REVIEW",
        note: row.status + " → " + v.status + ": " + v.note,
      },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniOpportunity",
      entityId: row.id,
      action: "alumni.opportunity.status.changed",
      before: { status: row.status, version: row.version },
      after: { status: v.status, version: row.version + 1 },
      metadata: {
        note: v.note,
        policyReference: v.policyReference ?? null,
        checklistConfirmed: v.checklistConfirmed,
      },
    });
    return { id: row.id };
  });
}

export async function reviseOpportunity(
  orgId: string,
  id: string,
  version: number,
  input: unknown,
) {
  const ctx = await requireNetworkAccess(orgId, "manage");
  parsed(idSchema, id);
  parsed(z.number().int().nonnegative(), version);
  const v = parsed(opportunitySchema, input);
  return networkTransaction(ctx, "manage", async (tx) => {
    const before = await findNetworkOpportunity(tx, orgId, id);
    if (!["DRAFT", "NEEDS_INFO"].includes(before.status) || before.dealId)
      throw new ValidationError(
        "Revise an unlinked draft or an offer that needs information. Reopen review before changing a ready offer.",
      );
    if (before.version !== version)
      throw new ValidationError("This opportunity changed. Refresh before editing it.");
    const [program, supporter] = await Promise.all([
      tx.alumniProgram.findFirst({ where: { organizationId: orgId, id: v.programId } }),
      tx.alumniSupporter.findFirst({
        where: { organizationId: orgId, id: v.supporterId, archivedAt: null },
      }),
    ]);
    if (!program || !supporter) throw new NotFoundError("Program or supporter");
    if (!supporter.adultAttestedAt)
      throw new ValidationError(
        "Update the contact and record adult consent before coordinating an offer.",
      );
    const updated = await tx.alumniOpportunity.updateMany({
      where: { organizationId: orgId, id, version },
      data: {
        programId: v.programId,
        supporterId: v.supporterId,
        kind: v.kind,
        audience: v.audience,
        title: v.title,
        description: v.description,
        location: v.location ?? null,
        externalUrl: v.externalUrl ?? null,
        compensationCents: v.compensationCents ?? null,
        compensationBasis: v.compensationBasis ?? null,
        businessPurpose: v.businessPurpose ?? null,
        deliverables: v.deliverables ?? null,
        version: { increment: 1 },
        reviewedAt: null,
        reviewedById: null,
        policyReference: null,
      },
    });
    if (updated.count !== 1)
      throw new ValidationError("This opportunity changed. Refresh and try again.");
    const snapshot = (row: typeof before) => ({
      programId: row.programId,
      supporterId: row.supporterId,
      kind: row.kind,
      audience: row.audience,
      title: row.title,
      description: row.description,
      location: row.location,
      externalUrl: row.externalUrl,
      compensationCents: row.compensationCents,
      compensationBasis: row.compensationBasis,
      businessPurpose: row.businessPurpose,
      deliverables: row.deliverables,
      version: row.version,
    });
    const after = await findNetworkOpportunity(tx, orgId, id);
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniOpportunity",
      entityId: id,
      action: "alumni.opportunity.revised",
      before: snapshot(before),
      after: snapshot(after),
    });
    return { id };
  });
}

export async function recordActivity(orgId: string, input: unknown) {
  const ctx = await requireNetworkAccess(orgId, "manage");
  const v = parsed(activitySchema, input);
  return networkTransaction(ctx, "manage", async (tx) => {
    const row = await findNetworkOpportunity(tx, orgId, v.opportunityId);
    if (
      v.kind !== "NOTE" &&
      (row.status !== "READY" || row.supporter.archivedAt || !row.supporter.adultAttestedAt)
    )
      throw new ValidationError("Complete review before recording coordination or outcomes.");
    if (v.kind === "PLEDGE" && row.kind !== "PROGRAM_GIFT")
      throw new ValidationError(
        "Pledges belong to program giving. Record commercial compensation in the agreement.",
      );
    if (
      ["APPLICATION", "INTERVIEW", "PLACEMENT"].includes(v.kind) &&
      !["JOB", "INTERNSHIP"].includes(row.kind)
    )
      throw new ValidationError("This outcome belongs to a job or internship.");
    if (v.kind === "MENTOR_SESSION" && row.kind !== "MENTORSHIP")
      throw new ValidationError("This outcome belongs to mentorship.");
    if (v.participantId) {
      const participant = await tx.alumniSupporter.findFirst({
        where: { organizationId: orgId, id: v.participantId, archivedAt: null },
      });
      if (!participant) throw new NotFoundError("Participating contact");
      if (!participant.adultAttestedAt)
        throw new ValidationError(
          "Record adult consent for the participant before coordinating this activity.",
        );
    }
    const activity = await tx.alumniActivity.create({
      data: {
        organizationId: orgId,
        opportunityId: row.id,
        actorUserId: ctx.user.userId,
        kind: v.kind,
        note: v.note,
        amountCents: v.amountCents ?? null,
        evidenceUrl: v.evidenceUrl ?? null,
        participantId: v.participantId ?? null,
      },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniActivity",
      entityId: activity.id,
      action: "alumni.activity.recorded",
      after: {
        opportunityId: row.id,
        kind: v.kind,
        amountCents: v.amountCents ?? null,
        participantId: v.participantId ?? null,
      },
      metadata: { verification: "OPERATOR_RECORDED", permissionConfirmed: v.permissionConfirmed },
    });
    return { id: row.id };
  });
}

export async function handoffToDeal(orgId: string, input: unknown) {
  const ctx = await requireNetworkAccess(orgId, "manage");
  const v = parsed(handoffSchema, input);
  return networkTransaction(ctx, "manage", async (tx) => {
    const row = await findNetworkOpportunity(tx, orgId, v.opportunityId);
    if (row.deal) {
      if (row.deal.athleteId !== v.athleteId)
        throw new ValidationError("This opportunity is already linked to another athlete's draft.");
      return row.deal;
    }
    if (
      !isNilKind(row.kind) ||
      row.status !== "READY" ||
      row.supporter.archivedAt ||
      !row.supporter.adultAttestedAt ||
      !row.deliverables ||
      !row.businessPurpose
    )
      throw new ValidationError("Review an active brand partnership before creating a draft.");
    const deal = await createAlumniDealDraft(tx, ctx, {
      athleteId: v.athleteId,
      title: row.title,
      kind: row.kind,
      counterpartyName: row.supporter.company ?? row.supporter.name,
      amountCents: row.compensationCents,
      compensationBasis: row.compensationBasis,
      deliverables: row.deliverables,
      businessPurpose: row.businessPurpose,
      opportunityId: row.id,
    });
    await tx.alumniOpportunity.update({
      where: { organizationId_id: { organizationId: orgId, id: row.id } },
      data: { dealId: deal.id, version: { increment: 1 } },
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniOpportunity",
      entityId: row.id,
      action: "alumni.opportunity.deal_linked",
      after: { dealId: deal.id, athleteId: v.athleteId, status: "DRAFT" },
      metadata: { permissionNote: v.permissionNote },
    });
    return deal;
  });
}

import type { Prisma } from "@prisma/client";
import type { ResolvedOrgContext } from "@/lib/auth/types";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { appendTransactionalAudit } from "@/modules/audit/transactional";
import { createDealSchema } from "./validators";

/** Internal, transaction-bound adapter. Caller resolves auth, reviews the opportunity and records permission. */
export async function createAlumniDealDraft(
  tx: Prisma.TransactionClient,
  ctx: ResolvedOrgContext,
  input: {
    athleteId: string;
    title: string;
    kind: string;
    counterpartyName: string;
    amountCents: number | null;
    compensationBasis: string | null;
    deliverables: string;
    businessPurpose: string;
    opportunityId: string;
  },
) {
  const athlete = await tx.athlete.findFirst({
    where: { id: input.athleteId, organizationId: ctx.orgId },
    select: { id: true, dateOfBirth: true },
  });
  if (!athlete) throw new NotFoundError("Athlete");
  const adultCutoff = new Date();
  adultCutoff.setUTCFullYear(adultCutoff.getUTCFullYear() - 18);
  if (!athlete.dateOfBirth || athlete.dateOfBirth > adultCutoff) {
    throw new ValidationError(
      "This pilot requires a confirmed adult athlete. Guardian-supported handoff is not enabled.",
    );
  }
  const category =
    input.kind === "CONTENT"
      ? "SOCIAL_MEDIA"
      : input.kind === "APPEARANCE"
        ? "APPEARANCE"
        : input.kind === "LICENSING"
          ? "LICENSING"
          : "ENDORSEMENT";
  const values = createDealSchema.parse({
    athleteId: athlete.id,
    title: input.title,
    category,
    counterpartyName: input.counterpartyName,
    sourceTag: "MANUAL",
    ...(input.amountCents !== null
      ? {
          compensationValue: input.amountCents / 100,
          compensationStructure:
            input.compensationBasis === "IN_KIND_ESTIMATE" ? "IN_KIND" : "FLAT_FEE",
        }
      : {}),
  });
  const deal = await tx.deal.create({
    data: {
      organizationId: ctx.orgId,
      createdById: ctx.user.userId,
      status: "DRAFT",
      athleteId: values.athleteId,
      title: values.title,
      category: values.category,
      counterpartyName: values.counterpartyName,
      sourceTag: values.sourceTag,
      compensationValue: values.compensationValue ?? null,
      compensationStructure: values.compensationStructure ?? null,
    },
  });
  await tx.deliverable.create({
    data: { organizationId: ctx.orgId, dealId: deal.id, title: input.deliverables.slice(0, 300) },
  });
  await tx.riskIssue.create({
    data: {
      organizationId: ctx.orgId,
      dealId: deal.id,
      type: "ALUMNI_INTAKE_REVIEW",
      severity: "MEDIUM",
      status: "OPEN",
      note:
        "Review the complete opportunity terms, permission, payer relationships and applicable requirements. Business purpose: " +
        input.businessPurpose +
        "\nPromised work and rights: " +
        input.deliverables,
    },
  });
  await appendTransactionalAudit(tx, {
    orgId: ctx.orgId,
    actor: { kind: "human", userId: ctx.user.userId },
    entityType: "Deal",
    entityId: deal.id,
    action: "deal.created",
    after: { status: "DRAFT", source: "ALUMNI_NETWORK", opportunityId: input.opportunityId },
  });
  return { id: deal.id, athleteId: deal.athleteId };
}

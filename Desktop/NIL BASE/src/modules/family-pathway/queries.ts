import type { Prisma } from "@prisma/client";
import { db, withOrgScope } from "@/lib/database";

const postureSelect = {
  id: true,
  organizationId: true,
  dealId: true,
  cashAmount: true,
  noncashValue: true,
  contingentValue: true,
  paymentTiming: true,
  deliverableSummary: true,
  businessPurpose: true,
  schoolAffiliation: true,
  associatedEntity: true,
  disclosurePlan: true,
  productOrService: true,
  mediaUsage: true,
  terminationTerms: true,
  imageRightsAfter: true,
  termLength: true,
  writtenTermsOnFile: true,
  agreementDate: true,
  activityPhase: true,
  officialOutcome: true,
  officialSubmissionReference: true,
  officialOutcomeEvidenceNote: true,
  officialOutcomeVerifiedAt: true,
} satisfies Prisma.DealCommercialPostureSelect;

export async function findPathway(organizationId: string, athleteId: string) {
  return db.athletePathwayProfile.findFirst({
    where: { athleteId, ...withOrgScope(organizationId) },
  });
}

export async function upsertPathway(
  organizationId: string,
  athleteId: string,
  data: Prisma.AthletePathwayProfileUncheckedCreateInput,
) {
  return db.athletePathwayProfile.upsert({
    where: { athleteId },
    create: data,
    update: data,
  });
}

export async function findPosture(organizationId: string, dealId: string) {
  return db.dealCommercialPosture.findFirst({
    where: { dealId, ...withOrgScope(organizationId) },
    select: postureSelect,
  });
}

export async function upsertPosture(
  organizationId: string,
  dealId: string,
  data: Prisma.DealCommercialPostureUncheckedUpdateInput,
) {
  return db.dealCommercialPosture.upsert({
    where: { dealId },
    create: { ...(data as Prisma.DealCommercialPostureUncheckedCreateInput), organizationId, dealId },
    update: data,
    select: postureSelect,
  });
}

export async function findAthleteForOrg(organizationId: string, athleteId: string) {
  return db.athlete.findFirst({
    where: { id: athleteId, ...withOrgScope(organizationId) },
    select: { id: true, firstName: true, lastName: true, dateOfBirth: true, organizationId: true },
  });
}

export async function findDealForOrg(organizationId: string, dealId: string) {
  return db.deal.findFirst({
    where: { id: dealId, ...withOrgScope(organizationId) },
    select: {
      id: true,
      athleteId: true,
      title: true,
      status: true,
      category: true,
      counterpartyName: true,
      compensationValue: true,
      organizationId: true,
    },
  });
}

export async function findGuardianLink(organizationId: string, athleteId: string, userId: string) {
  return db.athleteGuardian.findFirst({
    where: { ...withOrgScope(organizationId), athleteId, userId },
    select: {
      id: true,
      userId: true,
      portalAuthorized: true,
      accessScope: true,
      name: true,
      relationship: true,
    },
  });
}

export async function updateGuardianGrant(
  organizationId: string,
  guardianId: string,
  data: { portalAuthorized: boolean; accessScope: "NONE" | "MINOR_GUARDIAN" | "ADULT_EXPLICIT" },
) {
  return db.athleteGuardian.updateMany({
    where: { id: guardianId, ...withOrgScope(organizationId) },
    data,
  });
}

export async function listQueueDeals(organizationId: string) {
  return db.deal.findMany({
    where: {
      ...withOrgScope(organizationId),
      status: { in: ["DRAFT", "REVIEW", "NEEDS_INFO", "READY", "SUBMITTED", "REVISED"] },
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: {
      id: true,
      title: true,
      status: true,
      athleteId: true,
      counterpartyName: true,
      dueDate: true,
      updatedAt: true,
      athlete: { select: { firstName: true, lastName: true } },
      commercialPosture: { select: postureSelect },
    },
  });
}

export async function listAthleteDeals(organizationId: string, athleteId: string) {
  return db.deal.findMany({
    where: { ...withOrgScope(organizationId), athleteId },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: {
      id: true,
      title: true,
      status: true,
      athleteId: true,
      counterpartyName: true,
      commercialPosture: { select: { officialOutcome: true } },
    },
  });
}

export async function listPathwaysForAthletes(organizationId: string, athleteIds: string[]) {
  return db.athletePathwayProfile.findMany({
    where: { ...withOrgScope(organizationId), athleteId: { in: athleteIds } },
  });
}

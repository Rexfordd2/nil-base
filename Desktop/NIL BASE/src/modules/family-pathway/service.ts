import { requireOrgAccess } from "@/lib/auth";
import { requireAthletePortalContext } from "@/lib/auth/require-athlete-portal-context";
import { getCurrentUser } from "@/lib/auth";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { createAuditEvent } from "@/modules/audit";
import {
  analyzeDeal,
  assessOfficialClearance,
  blankDealTerms,
  evaluateGuardianAccess,
  type DealTermsInput,
  type OfficialClearanceInput,
} from "@/modules/nil-guidance";
import { toGuidanceProfile, type StoredPathway } from "./map";
import {
  findAthleteForOrg,
  findDealForOrg,
  findGuardianLink,
  findPathway,
  findPosture,
  listAthleteDeals,
  listPathwaysForAthletes,
  listQueueDeals,
  updateGuardianGrant,
  upsertPathway,
  upsertPosture,
} from "./queries";
import { guardianGrantSchema, officialOutcomeSchema, pathwayInputSchema, postureInputSchema } from "./validators";

function money(value: { toString(): string } | null): number | null {
  if (value === null) return null;
  const parsed = Number(value.toString());
  return Number.isFinite(parsed) ? parsed : null;
}

function storedFromRow(row: {
  ageBand: StoredPathway["ageBand"];
  jurisdiction: string | null;
  pathway: StoredPathway["pathway"];
  governingBody: string | null;
  division: string | null;
  schoolName: string | null;
  desiredActivity: string | null;
  hasProposedDeal: boolean;
  parentInvolved: boolean;
  advisorInvolved: boolean;
  complianceReviewerInvolved: boolean;
}): StoredPathway {
  return {
    ageBand: row.ageBand,
    jurisdiction: row.jurisdiction ?? "",
    pathway: row.pathway,
    governingBody: row.governingBody ?? "",
    division: row.division ?? "",
    schoolName: row.schoolName ?? "",
    desiredActivity: row.desiredActivity ?? "",
    hasProposedDeal: row.hasProposedDeal,
    parentInvolved: row.parentInvolved,
    advisorInvolved: row.advisorInvolved,
    complianceReviewerInvolved: row.complianceReviewerInvolved,
  };
}

export function termsFromPosture(posture: {
  cashAmount: { toString(): string } | null;
  noncashValue: { toString(): string } | null;
  contingentValue: { toString(): string } | null;
  paymentTiming: string | null;
  deliverableSummary: string | null;
  businessPurpose: string | null;
  schoolAffiliation: string | null;
  associatedEntity: string | null;
  disclosurePlan: string | null;
  productOrService: string | null;
  mediaUsage: string | null;
  terminationTerms: string | null;
  imageRightsAfter: string | null;
  termLength: string | null;
  writtenTermsOnFile: boolean;
  agreementDate: Date | null;
} | null, counterpartyName: string): DealTermsInput {
  const terms = blankDealTerms();
  terms.counterpartyName = counterpartyName;
  terms.payerName = counterpartyName;
  if (!posture) return terms;
  terms.cashAmount = money(posture.cashAmount);
  terms.noncashValue = money(posture.noncashValue);
  terms.contingentValue = money(posture.contingentValue);
  terms.paymentTiming = posture.paymentTiming ?? "";
  terms.deliverables = posture.deliverableSummary ?? "";
  terms.businessPurpose = posture.businessPurpose ?? "";
  terms.schoolAffiliation = (posture.schoolAffiliation as DealTermsInput["schoolAffiliation"]) || "unknown";
  terms.associatedEntity = (posture.associatedEntity as DealTermsInput["associatedEntity"]) || "unknown";
  terms.disclosurePlan = posture.disclosurePlan ?? "";
  terms.productOrService = posture.productOrService ?? "";
  terms.mediaUsage = posture.mediaUsage ?? "";
  terms.termination = posture.terminationTerms ?? "";
  terms.imageRightsAfter = posture.imageRightsAfter ?? "";
  terms.termLength = posture.termLength ?? "";
  terms.writtenTermsOnFile = posture.writtenTermsOnFile;
  terms.agreementDate = posture.agreementDate ? posture.agreementDate.toISOString().slice(0, 10) : null;
  return terms;
}

async function writePathway(orgId: string, athleteId: string, input: StoredPathway, actorUserId: string) {
  const parsed = pathwayInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError("Check the pathway answers.", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }
  const athlete = await findAthleteForOrg(orgId, athleteId);
  if (!athlete) throw new NotFoundError("Athlete", athleteId);
  const existing = await findPathway(orgId, athleteId);
  if (existing && existing.organizationId !== orgId) {
    throw new NotFoundError("Athlete", athleteId);
  }
  const saved = await upsertPathway(orgId, athleteId, {
    organizationId: orgId,
    athleteId,
    ...parsed.data,
  });
  await createAuditEvent({
    orgId,
    actorUserId,
    entityType: "AthletePathwayProfile",
    entityId: saved.id,
    action: "pathway.saved",
    after: { athleteId, pathway: saved.pathway, ageBand: saved.ageBand },
  });
  return saved;
}

export async function saveOwnPathway(orgId: string, input: StoredPathway) {
  const portal = await requireAthletePortalContext(orgId);
  return writePathway(orgId, portal.athleteId, input, portal.userId);
}

export async function savePathwayForAthlete(orgId: string, athleteId: string, input: StoredPathway) {
  const ctx = await requireOrgAccess(orgId, "athlete:update");
  return writePathway(orgId, athleteId, input, ctx.user.userId);
}

export async function getOwnPathwayAnalysis(orgId: string) {
  const portal = await requireAthletePortalContext(orgId);
  const row = await findPathway(orgId, portal.athleteId);
  return {
    athleteId: portal.athleteId,
    stored: row ? storedFromRow(row) : null,
    profile: row ? toGuidanceProfile(storedFromRow(row)) : null,
  };
}

export async function analyzeDealForOrg(orgId: string, dealId: string) {
  await requireOrgAccess(orgId, "deal:read");
  return buildAnalysis(orgId, dealId);
}

export async function analyzeDealForAthlete(orgId: string, dealId: string) {
  const portal = await requireAthletePortalContext(orgId, dealId);
  return buildAnalysis(orgId, dealId, portal.athleteId);
}

async function buildAnalysis(orgId: string, dealId: string, athleteId?: string) {
  const deal = await findDealForOrg(orgId, dealId);
  if (!deal || (athleteId && deal.athleteId !== athleteId)) throw new NotFoundError("Deal", dealId);
  const [pathway, posture] = await Promise.all([
    findPathway(orgId, deal.athleteId),
    findPosture(orgId, deal.id),
  ]);
  const stored = pathway ? storedFromRow(pathway) : null;
  const profile = stored
    ? toGuidanceProfile(stored)
    : toGuidanceProfile({
        ageBand: "UNKNOWN",
        jurisdiction: "",
        pathway: "OTHER",
        governingBody: "",
        division: "",
        schoolName: "",
        desiredActivity: "",
        hasProposedDeal: true,
        parentInvolved: false,
        advisorInvolved: false,
        complianceReviewerInvolved: false,
      });
  const terms = termsFromPosture(posture, deal.counterpartyName ?? "");
  return {
    deal,
    posture,
    stored,
    analysis: analyzeDeal(profile, terms),
  };
}

export async function savePostureForDeal(orgId: string, dealId: string, input: unknown) {
  const ctx = await requireOrgAccess(orgId, "deal:update");
  const parsed = postureInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError("Check the deal terms.", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }
  const deal = await findDealForOrg(orgId, dealId);
  if (!deal) throw new NotFoundError("Deal", dealId);
  const saved = await upsertPosture(orgId, dealId, {
    cashAmount: parsed.data.cashAmount,
    noncashValue: parsed.data.noncashValue,
    contingentValue: parsed.data.contingentValue,
    paymentTiming: parsed.data.paymentTiming,
    deliverableSummary: parsed.data.deliverableSummary,
    businessPurpose: parsed.data.businessPurpose,
    schoolAffiliation: parsed.data.schoolAffiliation,
    associatedEntity: parsed.data.associatedEntity,
    disclosurePlan: parsed.data.disclosurePlan,
    productOrService: parsed.data.productOrService,
    mediaUsage: parsed.data.mediaUsage,
    terminationTerms: parsed.data.terminationTerms,
    imageRightsAfter: parsed.data.imageRightsAfter,
    termLength: parsed.data.termLength,
    writtenTermsOnFile: parsed.data.writtenTermsOnFile,
    agreementDate: parsed.data.agreementDate ? new Date(`${parsed.data.agreementDate}T00:00:00.000Z`) : null,
  });
  await createAuditEvent({
    orgId,
    actorUserId: ctx.user.userId,
    entityType: "DealCommercialPosture",
    entityId: saved.id,
    action: "deal.posture.saved",
    after: { dealId, schoolAffiliation: saved.schoolAffiliation, writtenTermsOnFile: saved.writtenTermsOnFile },
  });
  return saved;
}

export async function recordOfficialOutcome(orgId: string, dealId: string, input: OfficialClearanceInput) {
  const ctx = await requireOrgAccess(orgId, "review:resolve");
  const parsed = officialOutcomeSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError("The official outcome could not be recorded.", parsed.error.flatten().fieldErrors as Record<string, string[]>);
  }
  const decision = assessOfficialClearance(parsed.data);
  if (!decision.allowed) throw new ValidationError(decision.reason);
  const deal = await findDealForOrg(orgId, dealId);
  if (!deal) throw new NotFoundError("Deal", dealId);
  const existing = await findPosture(orgId, dealId);
  const same =
    existing &&
    existing.officialOutcome === parsed.data.outcome &&
    (existing.officialSubmissionReference ?? "") === parsed.data.submissionReference.trim() &&
    (existing.officialOutcomeEvidenceNote ?? "") === parsed.data.evidenceNote.trim();
  if (same && existing) return existing;
  const saved = await upsertPosture(orgId, dealId, {
    officialOutcome: parsed.data.outcome,
    officialSubmissionReference: parsed.data.submissionReference.trim(),
    officialOutcomeEvidenceNote: parsed.data.evidenceNote.trim(),
    officialOutcomeVerifiedAt: parsed.data.outcome === "NOT_RECORDED" ? null : new Date(),
    officialOutcomeVerifiedById: ctx.user.userId,
  });
  await createAuditEvent({
    orgId,
    actorUserId: ctx.user.userId,
    entityType: "DealCommercialPosture",
    entityId: saved.id,
    action: "deal.official-outcome.recorded",
    ...(existing ? { before: { officialOutcome: existing.officialOutcome } } : {}),
    after: { dealId, officialOutcome: saved.officialOutcome, reference: saved.officialSubmissionReference },
  });
  return saved;
}

export async function setActivityPhase(orgId: string, dealId: string, phase: "INTAKE" | "FULFILLMENT" | "CLOSED") {
  const ctx = await requireOrgAccess(orgId, "deal:update");
  const deal = await findDealForOrg(orgId, dealId);
  if (!deal) throw new NotFoundError("Deal", dealId);
  const existing = await findPosture(orgId, dealId);
  if (existing?.activityPhase === phase) return existing;
  const saved = await upsertPosture(orgId, dealId, { activityPhase: phase });
  await createAuditEvent({
    orgId,
    actorUserId: ctx.user.userId,
    entityType: "DealCommercialPosture",
    entityId: saved.id,
    action: "deal.activity-phase.changed",
    ...(existing ? { before: { activityPhase: existing.activityPhase } } : {}),
    after: { dealId, activityPhase: phase },
  });
  return saved;
}

export async function grantGuardianAccess(
  orgId: string,
  athleteId: string,
  guardianId: string,
  input: { portalAuthorized: boolean; accessScope: "NONE" | "MINOR_GUARDIAN" | "ADULT_EXPLICIT" },
) {
  const ctx = await requireOrgAccess(orgId, "athlete:update");
  const parsed = guardianGrantSchema.safeParse(input);
  if (!parsed.success) throw new ValidationError("Guardian access was not valid.");
  const athlete = await findAthleteForOrg(orgId, athleteId);
  if (!athlete) throw new NotFoundError("Athlete", athleteId);
  if (parsed.data.portalAuthorized && !athlete.dateOfBirth) {
    throw new ValidationError("Add a date of birth before granting guardian access. Unknown age is not consent.");
  }
  const updated = await updateGuardianGrant(orgId, guardianId, parsed.data);
  if (updated.count !== 1) throw new NotFoundError("Guardian", guardianId);
  await createAuditEvent({
    orgId,
    actorUserId: ctx.user.userId,
    entityType: "AthleteGuardian",
    entityId: guardianId,
    action: "guardian.access.changed",
    after: { athleteId, ...parsed.data },
  });
  return parsed.data;
}

export async function getGuardianView(orgId: string, athleteId: string) {
  const user = await getCurrentUser();
  if (!user) throw new ForbiddenError("Sign in required.");
  const athlete = await findAthleteForOrg(orgId, athleteId);
  if (!athlete) throw new NotFoundError("Athlete", athleteId);
  const guardian = await findGuardianLink(orgId, athleteId, user.userId);
  const decision = evaluateGuardianAccess({
    guardianUserId: guardian?.userId ?? null,
    requestingUserId: user.userId,
    portalAuthorized: guardian?.portalAuthorized ?? false,
    accessScope: guardian?.accessScope ?? "NONE",
    athleteDateOfBirth: athlete.dateOfBirth,
    asOf: new Date(),
  });
  if (!decision.allowed) throw new ForbiddenError(decision.reason);
  const pathway = await findPathway(orgId, athleteId);
  const deals = await listAthleteDeals(orgId, athleteId);
  return {
    reason: decision.reason,
    athlete: { firstName: athlete.firstName, lastName: athlete.lastName },
    pathway: pathway ? storedFromRow(pathway) : null,
    deals: deals.map((deal) => ({
      id: deal.id,
      title: deal.title,
      status: deal.status,
      counterpartyName: deal.counterpartyName,
      officialOutcome: deal.commercialPosture?.officialOutcome ?? "NOT_RECORDED",
    })),
  };
}

export async function listComplianceQueue(orgId: string) {
  await requireOrgAccess(orgId, "deal:read");
  const deals = await listQueueDeals(orgId);
  const pathways = await listPathwaysForAthletes(orgId, [...new Set(deals.map((deal) => deal.athleteId))]);
  const byAthlete = new Map(pathways.map((row) => [row.athleteId, row]));
  return deals.map((deal) => {
    const pathway = byAthlete.get(deal.athleteId);
    const profile = toGuidanceProfile(
      pathway
        ? storedFromRow(pathway)
        : {
            ageBand: "UNKNOWN",
            jurisdiction: "",
            pathway: "OTHER",
            governingBody: "",
            division: "",
            schoolName: "",
            desiredActivity: "",
            hasProposedDeal: true,
            parentInvolved: false,
            advisorInvolved: false,
            complianceReviewerInvolved: false,
          },
    );
    const analysis = analyzeDeal(profile, termsFromPosture(deal.commercialPosture, deal.counterpartyName ?? ""));
    return {
      id: deal.id,
      athleteId: deal.athleteId,
      athleteName: `${deal.athlete.firstName} ${deal.athlete.lastName}`,
      title: deal.title,
      status: deal.status,
      dueDate: deal.dueDate,
      officialOutcome: deal.commercialPosture?.officialOutcome ?? "NOT_RECORDED",
      activityPhase: deal.commercialPosture?.activityPhase ?? "INTAKE",
      reporting: analysis.reporting.headline,
      deadline: analysis.reporting.deadline,
      missing: analysis.missing.map((item) => item.label),
      source: analysis.reporting.source,
    };
  });
}

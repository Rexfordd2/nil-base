import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/database";
import { ForbiddenError, NotFoundError, UnauthenticatedError, ValidationError } from "@/lib/errors";
import type { AuthUser, ResolvedOrgContext } from "@/lib/auth/types";
import { findDocumentById } from "@/modules/deal-documents/queries";
import { getDownloadUrl } from "@/modules/deal-documents/service";
import {
  analyzeDealForOrg,
  getGuardianView,
  getOwnPathwayAnalysis,
  recordOfficialOutcome,
  saveOwnPathway,
} from "@/modules/family-pathway/service";
import { resolveRiskIssue } from "@/modules/review/service";
import { transitionDealStatus } from "@/modules/deals/service";

const session = vi.hoisted(() => ({
  user: null as AuthUser | null,
  context: null as ResolvedOrgContext | null,
}));

vi.mock("@/lib/auth/get-current-user", () => ({
  getCurrentUser: vi.fn(async () => session.user),
}));

vi.mock("@/lib/auth/require-org-membership", () => ({
  requireOrgMembership: vi.fn(async (orgId: string) => {
    if (!session.context || session.context.orgId !== orgId) {
      throw new Error("No membership for this organization.");
    }
    return session.context;
  }),
}));

const orgA = randomUUID();
const orgB = randomUUID();
const athleteUserId = randomUUID();
const guardianUserId = randomUUID();
const unauthorizedGuardianUserId = randomUUID();
const advisorUserId = randomUUID();
const reviewerUserId = randomUUID();
const viewerUserId = randomUUID();
const orgBUserId = randomUUID();
const athleteAId = randomUUID();
const athleteBId = randomUUID();
const minorDob = new Date("2012-04-02T00:00:00.000Z");

function authUser(userId: string, email: string, name: string, orgId: string): AuthUser {
  return {
    userId,
    clerkUserId: `fixture-${userId}`,
    email,
    name,
    activeOrganizationId: orgId,
  };
}

function orgContext(orgId: string, role: ResolvedOrgContext["role"], user: AuthUser): ResolvedOrgContext {
  return { orgId, role, user };
}

const pathwayInput = {
  ageBand: "UNDER_18" as const,
  jurisdiction: "US-CA",
  pathway: "HIGH_SCHOOL" as const,
  governingBody: "CIF",
  division: "High school",
  schoolName: "Synthetic High School",
  desiredActivity: "One local appearance",
  hasProposedDeal: true,
  parentInvolved: true,
  advisorInvolved: true,
  complianceReviewerInvolved: true,
};

describe("Family pathway acceptance on PostgreSQL", () => {
  let dealAId = "";
  let documentAId = "";
  let issueAId = "";

  beforeAll(async () => {
    await db.organization.createMany({
      data: [
        { id: orgA, clerkOrgId: `test_${orgA}`, name: "Synthetic Organization A", type: "OPERATOR" },
        { id: orgB, clerkOrgId: `test_${orgB}`, name: "Synthetic Organization B", type: "OPERATOR" },
      ],
    });
    await db.user.createMany({
      data: [
        authUser(athleteUserId, "athlete-a@example.test", "Athlete A", orgA),
        authUser(guardianUserId, "guardian-a@example.test", "Authorized Guardian", orgA),
        authUser(unauthorizedGuardianUserId, "guardian-denied@example.test", "Unauthorized Guardian", orgA),
        authUser(advisorUserId, "advisor-a@example.test", "Advisor A", orgA),
        authUser(reviewerUserId, "reviewer-a@example.test", "Compliance Reviewer", orgA),
        authUser(viewerUserId, "viewer-a@example.test", "Viewer A", orgA),
        authUser(orgBUserId, "advisor-b@example.test", "Advisor B", orgB),
      ].map((user) => ({
        id: user.userId,
        clerkUserId: user.clerkUserId,
        email: user.email,
        name: user.name,
      })),
    });
    await db.organizationMembership.createMany({
      data: [
        { organizationId: orgA, userId: advisorUserId, role: "ADVISOR" },
        { organizationId: orgA, userId: reviewerUserId, role: "REVIEWER" },
        { organizationId: orgA, userId: viewerUserId, role: "VIEWER" },
        { organizationId: orgA, userId: athleteUserId, role: "ATHLETE" },
        { organizationId: orgB, userId: orgBUserId, role: "ADVISOR" },
      ],
    });
    await db.athlete.createMany({
      data: [
        {
          id: athleteAId,
          organizationId: orgA,
          firstName: "Synthetic",
          lastName: "AthleteA",
          dateOfBirth: minorDob,
          sport: "Football",
          eligibilityStatus: "ACTIVE",
          createdById: advisorUserId,
          portalUserId: athleteUserId,
        },
        {
          id: athleteBId,
          organizationId: orgB,
          firstName: "Synthetic",
          lastName: "AthleteB",
          sport: "Football",
          eligibilityStatus: "ACTIVE",
          createdById: orgBUserId,
        },
      ],
    });
    await db.athleteGuardian.createMany({
      data: [
        {
          organizationId: orgA,
          athleteId: athleteAId,
          userId: guardianUserId,
          name: "Authorized Guardian",
          relationship: "Parent",
          portalAuthorized: true,
          accessScope: "MINOR_GUARDIAN",
        },
        {
          organizationId: orgA,
          athleteId: athleteAId,
          userId: unauthorizedGuardianUserId,
          name: "Unauthorized Guardian",
          relationship: "Neighbor",
          portalAuthorized: false,
          accessScope: "NONE",
        },
      ],
    });
    const deal = await db.deal.create({
      data: {
        organizationId: orgA,
        athleteId: athleteAId,
        title: "Synthetic local appearance",
        category: "APPEARANCE",
        status: "DRAFT",
        createdById: advisorUserId,
      },
    });
    dealAId = deal.id;
    const document = await db.document.create({
      data: {
        organizationId: orgA,
        athleteId: athleteAId,
        dealId: dealAId,
        filename: "synthetic-terms.pdf",
        mimeType: "application/pdf",
        sizeBytes: 128,
        storageKey: `orgs/${orgA}/deal/${dealAId}/${randomUUID()}.pdf`,
        uploadedById: advisorUserId,
      },
    });
    documentAId = document.id;
    const issue = await db.riskIssue.create({
      data: {
        organizationId: orgA,
        dealId: dealAId,
        type: "disclosure",
        severity: "MEDIUM",
        status: "OPEN",
        note: "Synthetic disclosure question",
      },
    });
    issueAId = issue.id;
  });

  afterAll(async () => {
    await db.dealCommercialPosture.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.athletePathwayProfile.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.riskIssue.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.document.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.dealRevision.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.auditEvent.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.timelineEvent.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.notification.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.athleteGuardian.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.deal.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.athlete.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.organizationMembership.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });
    await db.user.deleteMany({
      where: {
        id: {
          in: [athleteUserId, guardianUserId, unauthorizedGuardianUserId, advisorUserId, reviewerUserId, viewerUserId, orgBUserId],
        },
      },
    });
    await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
    await db.$disconnect();
  });

  it("persists an athlete pathway after sign-out and return", async () => {
    session.user = authUser(athleteUserId, "athlete-a@example.test", "Athlete A", orgA);
    session.context = null;
    const saved = await saveOwnPathway(orgA, pathwayInput);
    expect(saved.athleteId).toBe(athleteAId);

    session.user = null;
    await expect(getOwnPathwayAnalysis(orgA)).rejects.toBeInstanceOf(UnauthenticatedError);
    const storedWhileSignedOut = await db.athletePathwayProfile.findFirst({
      where: { organizationId: orgA, athleteId: athleteAId },
    });
    expect(storedWhileSignedOut?.schoolName).toBe("Synthetic High School");
    expect(storedWhileSignedOut?.pathway).toBe("HIGH_SCHOOL");

    session.user = authUser(athleteUserId, "athlete-a@example.test", "Athlete A", orgA);
    const returned = await getOwnPathwayAnalysis(orgA);
    expect(returned.stored?.jurisdiction).toBe("US-CA");
    expect(returned.athleteId).toBe(athleteAId);
  });

  it("requires a verified guardian relationship and sufficient age context", async () => {
    session.user = authUser(guardianUserId, "guardian-a@example.test", "Authorized Guardian", orgA);
    const view = await getGuardianView(orgA, athleteAId);
    expect(view.athlete.lastName).toBe("AthleteA");
    expect(view.deals.some((deal) => deal.id === dealAId)).toBe(true);

    await db.athlete.update({ where: { id: athleteAId }, data: { dateOfBirth: null } });
    await expect(getGuardianView(orgA, athleteAId)).rejects.toBeInstanceOf(ForbiddenError);
    await db.athlete.update({ where: { id: athleteAId }, data: { dateOfBirth: minorDob } });
  });

  it("denies an unauthorized guardian", async () => {
    session.user = authUser(unauthorizedGuardianUserId, "guardian-denied@example.test", "Unauthorized Guardian", orgA);
    await expect(getGuardianView(orgA, athleteAId)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("keeps organization B away from organization A records", async () => {
    session.user = authUser(orgBUserId, "advisor-b@example.test", "Advisor B", orgB);
    session.context = orgContext(orgB, "ADVISOR", session.user);
    expect(await db.athlete.findFirst({ where: { id: athleteAId, organizationId: orgB } })).toBeNull();
    expect(await db.deal.findFirst({ where: { id: dealAId, organizationId: orgB } })).toBeNull();
    expect(await findDocumentById(documentAId, orgB)).toBeNull();
    await expect(getDownloadUrl(documentAId, orgB)).rejects.toBeInstanceOf(NotFoundError);
    await expect(analyzeDealForOrg(orgA, dealAId)).rejects.toThrow(/No membership/);
    await expect(analyzeDealForOrg(orgB, dealAId)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getGuardianView(orgA, athleteAId)).rejects.toBeInstanceOf(ForbiddenError);
    const orgADocument = await findDocumentById(documentAId, orgA);
    expect(orgADocument?.organizationId).toBe(orgA);
  });

  it("audits an authorized review status change and rejects a viewer", async () => {
    session.user = authUser(viewerUserId, "viewer-a@example.test", "Viewer A", orgA);
    session.context = orgContext(orgA, "VIEWER", session.user);
    await expect(transitionDealStatus(orgA, dealAId, "REVIEW", "Viewer cannot advance review.")).rejects.toBeInstanceOf(ForbiddenError);

    session.user = authUser(advisorUserId, "advisor-a@example.test", "Advisor A", orgA);
    session.context = orgContext(orgA, "ADVISOR", session.user);
    const updated = await transitionDealStatus(orgA, dealAId, "REVIEW", "Advisor moved the synthetic deal to review.");
    expect(updated.status).toBe("REVIEW");
    const dealAudit = await db.auditEvent.findFirst({
      where: { organizationId: orgA, entityId: dealAId, action: "deal.status.changed" },
    });
    expect(dealAudit).not.toBeNull();

    session.user = authUser(reviewerUserId, "reviewer-a@example.test", "Compliance Reviewer", orgA);
    session.context = orgContext(orgA, "REVIEWER", session.user);
    const resolved = await resolveRiskIssue({
      orgId: orgA,
      issueId: issueAId,
      resolutionNote: "Synthetic reviewer confirmed the disclosure note is in the file.",
    });
    expect(resolved.status).toBe("RESOLVED");
    const issueAudit = await db.auditEvent.findFirst({
      where: { organizationId: orgA, entityId: issueAId, action: "risk-issue.resolved" },
    });
    expect(issueAudit?.actorUserId).toBe(reviewerUserId);
  });

  it("rejects official clearance without external evidence and attestation", async () => {
    session.user = authUser(reviewerUserId, "reviewer-a@example.test", "Compliance Reviewer", orgA);
    session.context = orgContext(orgA, "REVIEWER", session.user);
    await expect(
      recordOfficialOutcome(orgA, dealAId, {
        outcome: "OFFICIALLY_CLEARED_VERIFIED",
        submissionReference: "",
        evidenceNote: "too short",
        verifierAttestation: false,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    const blocked = await db.dealCommercialPosture.findFirst({ where: { organizationId: orgA, dealId: dealAId } });
    expect(blocked?.officialOutcome ?? "NOT_RECORDED").not.toBe("OFFICIALLY_CLEARED_VERIFIED");

    const saved = await recordOfficialOutcome(orgA, dealAId, {
      outcome: "OFFICIALLY_CLEARED_VERIFIED",
      submissionReference: "EXT-2026-SYNTH",
      evidenceNote: "Reviewed the fictional external acknowledgement supplied by the authorized reviewer.",
      verifierAttestation: true,
    });
    expect(saved.officialOutcome).toBe("OFFICIALLY_CLEARED_VERIFIED");
    const clearanceAudit = await db.auditEvent.findFirst({
      where: { organizationId: orgA, entityId: saved.id, action: "deal.official-outcome.recorded" },
    });
    expect(clearanceAudit).not.toBeNull();

    const persistedDeal = await db.deal.findFirst({ where: { id: dealAId, organizationId: orgA } });
    expect(persistedDeal?.status).toBe("REVIEW");
  });
});

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/database";
import { getNetworkOverview } from "@/modules/alumni-network/overview";
import { getSupporter, updateSupporter } from "@/modules/alumni-network/supporters";
import { appendTransactionalAudit } from "@/modules/audit/transactional";
import type { ResolvedOrgContext } from "@/lib/auth/types";

// Stub the external identity boundary only. All service, authorization-in-transaction,
// Prisma, constraints and audit writes use a real disposable PostgreSQL database.
const session = vi.hoisted(() => ({ context: null as ResolvedOrgContext | null }));
vi.mock("@/lib/auth", () => ({
  requireOrgMembership: vi.fn(async (orgId: string) => {
    if (!session.context || orgId !== session.context.orgId) throw new Error("No membership");
    return session.context;
  }),
}));
vi.mock("@/lib/auth/require-live-session", () => ({
  requireLiveSession: vi.fn(async () => undefined),
}));
import {
  archiveSupporter,
  createOpportunity,
  createProgram,
  createSupporter,
  getDirectory,
  getOpportunity,
  handoffToDeal,
  recordActivity,
  reviseOpportunity,
  transitionOpportunity,
  verifyGivingDestination,
} from "@/modules/alumni-network/service";

const orgId = randomUUID(),
  otherOrgId = randomUUID(),
  userId = randomUUID();
const adultId = randomUUID(),
  otherAthleteId = randomUUID(),
  minorId = randomUUID();
let programId: string,
  supporterId: string,
  participantId: string,
  foreignProgramId: string,
  foreignSupporterId: string;
const context: ResolvedOrgContext = {
  orgId,
  role: "OWNER",
  user: {
    userId,
    clerkUserId: "alumni-database-fixture-" + userId,
    email: "owner@example.org",
    name: "Test owner",
    activeOrganizationId: orgId,
  },
};
const programInput = () => ({
  name: "Program " + randomUUID(),
  institution: "Synthetic University",
  sport: "Volleyball",
  jurisdiction: "US-CA",
  level: "NCAA_D1",
});
const offer = (kind = "JOB") => ({
  programId,
  supporterId,
  kind,
  audience: kind === "PROGRAM_GIFT" ? "PROGRAM" : "ADULT_ALUMNI",
  title: "Synthetic alumni opportunity",
  description: "Documented opportunity for the test institution.",
  ...(["ENDORSEMENT", "CONTENT"].includes(kind)
    ? {
        businessPurpose: "Promote the business's actual products.",
        deliverables: "One approved social media post with clear disclosure.",
      }
    : {}),
});
async function reviewed(kind = "JOB") {
  const row = await createOpportunity(orgId, offer(kind));
  await transitionOpportunity(orgId, {
    id: row.id,
    version: 0,
    status: "REVIEW",
    note: "Ready for reviewer.",
    checklistConfirmed: false,
  });
  await transitionOpportunity(orgId, {
    id: row.id,
    version: 1,
    status: "READY",
    note: "Institutional requirements reviewed.",
    checklistConfirmed: true,
    policyReference: "Synthetic policy, 2026-09-12. Fixture only.",
  });
  return row;
}
beforeAll(async () => {
  process.env["ALUMNI_NETWORK_ENABLED"] = "true";
  process.env["ALUMNI_NETWORK_ORG_IDS"] = orgId;
  await db.organization.createMany({
    data: [orgId, otherOrgId].map((id) => ({
      id,
      clerkOrgId: "test_" + id,
      name: "Synthetic org",
      type: "OPERATOR",
    })),
  });
  await db.user.create({
    data: {
      id: userId,
      clerkUserId: context.user.clerkUserId,
      email: context.user.email,
      name: context.user.name,
    },
  });
  await db.organizationMembership.create({
    data: { organizationId: orgId, userId, role: "OWNER" },
  });
  session.context = context;
  programId = (await createProgram(orgId, programInput())).id;
  supporterId = (
    await createSupporter(orgId, {
      name: "Consenting adult employer",
      email: "EMPLOYER@example.org",
      kind: "EMPLOYER",
      company: "Synthetic company",
      relationshipNotes: "Alumnus; reviewer determines relevant association.",
      adultConfirmed: true,
      consentNote: "Adult consent recorded in synthetic fixture.",
      preferredProgramIds: [programId],
    })
  ).id;
  participantId = (
    await createSupporter(orgId, {
      name: "Consenting adult alum",
      email: "alum@example.org",
      kind: "ALUM",
      relationshipNotes: "Graduated student.",
      adultConfirmed: true,
      consentNote: "Adult consent recorded in synthetic fixture.",
      preferredProgramIds: [programId],
    })
  ).id;
  foreignProgramId = (
    await db.alumniProgram.create({
      data: { ...programInput(), organizationId: otherOrgId, createdById: userId },
    })
  ).id;
  foreignSupporterId = (
    await db.alumniSupporter.create({
      data: {
        organizationId: otherOrgId,
        name: "Other tenant contact",
        email: "private@example.org",
        kind: "ALUM",
        relationshipNotes: "Private",
        consentNote: "Fixture",
        createdById: userId,
      },
    })
  ).id;
  await db.athlete.createMany({
    data: [adultId, otherAthleteId, minorId].map((id) => ({
      id,
      organizationId: id === otherAthleteId ? otherOrgId : orgId,
      firstName: "Synthetic",
      lastName: "Athlete",
      sport: "Volleyball",
      eligibilityStatus: "ACTIVE",
      createdById: userId,
      dateOfBirth: new Date(id === minorId ? "2015-01-01" : "1995-01-01"),
    })),
  });
});
beforeEach(() => {
  session.context = context;
});
afterAll(async () => {
  await db.alumniActivity.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.alumniOpportunity.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.alumniPreference.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.alumniSupporter.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.alumniProgram.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.auditEvent.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.timelineEvent.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.notification.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.deliverable.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.riskIssue.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.dealParty.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.dealMetricEvent.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.dealRevision.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.deal.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.athlete.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.organizationMembership.deleteMany({
    where: { organizationId: { in: [orgId, otherOrgId] } },
  });
  await db.user.deleteMany({ where: { id: userId } });
  await db.organization.deleteMany({ where: { id: { in: [orgId, otherOrgId] } } });
  await db.$disconnect();
});

describe("Alumni Network with real PostgreSQL", () => {
  it("persists normalized contacts and preferences and excludes another tenant", async () => {
    const directory = await getDirectory(orgId);
    expect(directory.supporters.find((s) => s.id === supporterId)?.email).toBe(
      "employer@example.org",
    );
    expect(directory.supporters.find((s) => s.id === supporterId)?.preferences[0]?.program.id).toBe(
      programId,
    );
    expect(directory.supporters.some((s) => s.id === foreignSupporterId)).toBe(false);
    expect(directory.programs.some((p) => p.id === foreignProgramId)).toBe(false);
  });
  it("rejects cross-tenant parent references in the service and the database", async () => {
    await expect(
      createOpportunity(orgId, { ...offer(), programId: foreignProgramId }),
    ).rejects.toThrow();
    await expect(
      db.alumniOpportunity.create({
        data: {
          ...offer(),
          organizationId: orgId,
          programId: foreignProgramId,
          createdById: userId,
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });
    await expect(
      db.alumniPreference.create({
        data: { organizationId: orgId, supporterId, programId: foreignProgramId },
      }),
    ).rejects.toMatchObject({ code: "P2003" });
  });
  it("does not reveal a foreign opportunity by ID", async () => {
    const foreign = await db.alumniOpportunity.create({
      data: {
        ...offer(),
        organizationId: otherOrgId,
        programId: foreignProgramId,
        supporterId: foreignSupporterId,
        createdById: userId,
      },
    });
    await expect(getOpportunity(orgId, foreign.id)).rejects.toThrow("Opportunity");
  });
  it("requires review evidence, prevents stale transitions, and retains revisions", async () => {
    const row = await createOpportunity(orgId, offer());
    await expect(
      transitionOpportunity(orgId, {
        id: row.id,
        version: 0,
        status: "READY",
        note: "Bypass attempt",
        checklistConfirmed: true,
        policyReference: "Fixture",
      }),
    ).rejects.toThrow();
    await transitionOpportunity(orgId, {
      id: row.id,
      version: 0,
      status: "REVIEW",
      note: "Please review.",
      checklistConfirmed: false,
    });
    await expect(
      transitionOpportunity(orgId, {
        id: row.id,
        version: 1,
        status: "READY",
        note: "Missing policy",
        checklistConfirmed: true,
      }),
    ).rejects.toThrow();
    await transitionOpportunity(orgId, {
      id: row.id,
      version: 1,
      status: "NEEDS_INFO",
      note: "Add the supervisor.",
      checklistConfirmed: false,
    });
    await reviseOpportunity(orgId, row.id, 2, {
      ...offer(),
      description: "Supervisor and actual job duties now documented.",
    });
    await expect(reviseOpportunity(orgId, row.id, 2, offer())).rejects.toThrow("changed");
    expect((await getOpportunity(orgId, row.id)).opportunity.version).toBe(3);
    expect(
      await db.auditEvent.count({
        where: { organizationId: orgId, entityId: row.id, action: "alumni.opportunity.revised" },
      }),
    ).toBe(1);
  });
  it("rechecks database roles even when the identity snapshot is stale", async () => {
    await db.organizationMembership.update({
      where: { organizationId_userId: { organizationId: orgId, userId } },
      data: { role: "VIEWER" },
    });
    try {
      await expect(createProgram(orgId, programInput())).rejects.toThrow();
    } finally {
      await db.organizationMembership.update({
        where: { organizationId_userId: { organizationId: orgId, userId } },
        data: { role: "OWNER" },
      });
    }
  });
  it("rolls back a service mutation when its audit insert fails", async () => {
    // Test-only trigger in this purpose-built database. Never installed by an application migration.
    await db.$executeRawUnsafe(
      `CREATE FUNCTION alumni_test_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'alumni.program.created' THEN RAISE EXCEPTION 'Synthetic audit outage'; END IF; RETURN NEW; END $$`,
    );
    await db.$executeRawUnsafe(
      `CREATE TRIGGER alumni_test_audit_failure BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION alumni_test_audit_failure()`,
    );
    const input = programInput();
    try {
      await expect(createProgram(orgId, input)).rejects.toThrow();
      expect(
        await db.alumniProgram.count({ where: { organizationId: orgId, name: input.name } }),
      ).toBe(0);
    } finally {
      await db.$executeRawUnsafe(`DROP TRIGGER alumni_test_audit_failure ON audit_events`);
      await db.$executeRawUnsafe(`DROP FUNCTION alumni_test_audit_failure()`);
    }
  });
  it("persists a system audit actor without an invalid user foreign key", async () => {
    await db.$transaction((tx) =>
      appendTransactionalAudit(tx, {
        orgId,
        actor: { kind: "system", name: "alumni-test" },
        entityType: "AlumniProgram",
        entityId: programId,
        action: "alumni.test.system",
      }),
    );
    const audit = await db.auditEvent.findFirstOrThrow({
      where: { organizationId: orgId, action: "alumni.test.system" },
    });
    expect(audit.actorUserId).toBeNull();
    expect(audit.metadata).toMatchObject({ actorKind: "system", systemActor: "alumni-test" });
  });
  it("separates a giving pledge from receipt evidence and requires a verified destination", async () => {
    const row = await createOpportunity(orgId, offer("PROGRAM_GIFT"));
    await transitionOpportunity(orgId, {
      id: row.id,
      version: 0,
      status: "REVIEW",
      note: "Review giving destination.",
      checklistConfirmed: false,
    });
    const ready = {
      id: row.id,
      version: 1,
      status: "READY",
      note: "Reviewed.",
      checklistConfirmed: true,
      policyReference: "Synthetic gift acceptance policy, 2026-09-12",
    };
    await expect(transitionOpportunity(orgId, ready)).rejects.toThrow("destination");
    await verifyGivingDestination(orgId, programId, {
      givingUrl: "https://example.org/give",
      recipientName: "Synthetic foundation",
      evidence: "Official destination confirmed, synthetic test only.",
      confirmed: true,
    });
    await transitionOpportunity(orgId, ready);
    await recordActivity(orgId, {
      opportunityId: row.id,
      kind: "PLEDGE",
      note: "Pledge only",
      amountCents: 50000,
    });
    await expect(
      recordActivity(orgId, {
        opportunityId: row.id,
        kind: "RECEIPT_RECORDED",
        note: "Missing evidence",
        amountCents: 50000,
      }),
    ).rejects.toThrow();
    expect(
      (await getOpportunity(orgId, row.id)).activities.filter((a) => a.kind === "PLEDGE"),
    ).toHaveLength(1);
  });
  it("links permissioned career outcomes to a same-tenant active participant", async () => {
    const row = await reviewed();
    const activity = {
      opportunityId: row.id,
      kind: "INTERVIEW",
      note: "Interview took place with consent.",
      permissionConfirmed: true,
    };
    await expect(
      recordActivity(orgId, { ...activity, participantId: foreignSupporterId }),
    ).rejects.toThrow();
    await recordActivity(orgId, { ...activity, participantId });
    expect((await getOpportunity(orgId, row.id)).activities[0]?.participant?.name).toBe(
      "Consenting adult alum",
    );
    await expect(
      recordActivity(orgId, { ...activity, participantId, permissionConfirmed: false }),
    ).rejects.toThrow();
  });
  it("creates one atomic NIL draft with review issue and deliverable; retry is idempotent", async () => {
    const row = await reviewed("ENDORSEMENT");
    const input = {
      opportunityId: row.id,
      athleteId: adultId,
      permissionNote: "Athlete expressly authorized this draft.",
      permissionConfirmed: true,
    };
    const draft = await handoffToDeal(orgId, input);
    expect(await handoffToDeal(orgId, input)).toEqual(draft);
    const persisted = await db.deal.findUniqueOrThrow({
      where: { id: draft.id },
      include: { riskIssues: true, deliverables: true },
    });
    expect(persisted.status).toBe("DRAFT");
    expect(persisted.riskIssues).toHaveLength(1);
    expect(persisted.deliverables).toHaveLength(1);
    expect(
      await db.auditEvent.count({
        where: { organizationId: orgId, entityId: draft.id, action: "deal.created" },
      }),
    ).toBe(1);
    await expect(handoffToDeal(orgId, { ...input, athleteId: otherAthleteId })).rejects.toThrow();
  });
  it("blocks a foreign athlete and a minor without creating a deal", async () => {
    const row = await reviewed("CONTENT");
    const input = {
      opportunityId: row.id,
      permissionNote: "Synthetic permission",
      permissionConfirmed: true,
    };
    await expect(handoffToDeal(orgId, { ...input, athleteId: otherAthleteId })).rejects.toThrow();
    await expect(handoffToDeal(orgId, { ...input, athleteId: minorId })).rejects.toThrow("adult");
    expect((await getOpportunity(orgId, row.id)).opportunity.dealId).toBeNull();
  });
  it("keeps youth NIL and prospect coordination out of pilot readiness", async () => {
    const row = await createOpportunity(orgId, { ...offer(), audience: "MINORS_OR_PROSPECTS" });
    await transitionOpportunity(orgId, {
      id: row.id,
      version: 0,
      status: "REVIEW",
      note: "Scope review.",
      checklistConfirmed: false,
    });
    await expect(
      transitionOpportunity(orgId, {
        id: row.id,
        version: 1,
        status: "READY",
        note: "Scope review.",
        checklistConfirmed: true,
        policyReference: "Synthetic policy",
      }),
    ).rejects.toThrow("pilot");
  });
  it("revises a contact atomically and rejects the old version", async () => {
    const contact = await getSupporter(orgId, participantId);
    const revision = {
      name: contact.name,
      email: contact.email,
      kind: contact.kind,
      company: "New employer",
      expertise: "Operations",
      relationshipNotes: contact.relationshipNotes,
      consentNote: contact.consentNote,
      adultConfirmed: true,
      preferredProgramIds: [programId],
    };
    await updateSupporter(orgId, participantId, contact.version, revision);
    const updated = await getSupporter(orgId, participantId);
    expect(updated.company).toBe("New employer");
    expect(updated.preferences).toHaveLength(1);
    expect(updated.version).toBe(contact.version + 1);
    await expect(updateSupporter(orgId, participantId, contact.version, revision)).rejects.toThrow(
      "changed",
    );
  });
  it("requires explicit consent attestation for a contact imported from v1", async () => {
    await db.alumniSupporter.update({
      where: { id: participantId },
      data: { adultAttestedAt: null },
    });
    await expect(
      createOpportunity(orgId, { ...offer(), supporterId: participantId }),
    ).rejects.toThrow("adult consent");
    const contact = await getSupporter(orgId, participantId);
    await updateSupporter(orgId, participantId, contact.version, {
      name: contact.name,
      email: contact.email,
      kind: contact.kind,
      relationshipNotes: contact.relationshipNotes,
      consentNote: contact.consentNote,
      adultConfirmed: true,
      preferredProgramIds: [programId],
    });
    expect((await getSupporter(orgId, participantId)).adultAttestedAt).not.toBeNull();
  });
  it("reads operational counts without exposing another organization's queue", async () => {
    const foreign = await db.alumniOpportunity.create({ data: { ...offer(), organizationId: otherOrgId, programId: foreignProgramId, supporterId: foreignSupporterId, createdById: userId, status: "REVIEW", updatedAt: new Date("2000-01-01") } });
    const overview = await getNetworkOverview(orgId);
    expect(overview.programs).toBeGreaterThanOrEqual(1);
    expect(overview.contacts).toBe(2);
    expect(overview.lanes.map((lane) => lane.key)).toEqual([
      "CAREER",
      "GIVING",
      "BRAND",
      "SERVICE",
    ]);
    expect(overview.queue.every((entry) => entry.id !== foreign.id)).toBe(
      true,
    );
    expect(overview.attestationsNeeded).toBe(0);
  });
  it("stops new coordination after a supporter withdraws", async () => {
    const row = await reviewed();
    await archiveSupporter(orgId, supporterId, "Consent withdrawn by contact.");
    await expect(
      recordActivity(orgId, {
        opportunityId: row.id,
        kind: "INTRODUCTION",
        note: "Blocked attempt",
        participantId,
        permissionConfirmed: true,
      }),
    ).rejects.toThrow();
    await expect(createOpportunity(orgId, offer())).rejects.toThrow();
    expect((await getDirectory(orgId)).supporters.some((s) => s.id === supporterId)).toBe(false);
  });
});

/**
 * Integration tests: athlete record flow.
 *
 * Exercises the full service + queries path using a mocked DB client.
 * Verifies org isolation, permission enforcement, audit emission, and
 * subordinate record creation across the athlete domain.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError, NotFoundError } from "@/lib/errors";

// ── DB mock ──────────────────────────────────────────────────────────────────
vi.mock("@/lib/database", () => ({
  db: {
    athlete: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    schoolHistory: {
      create: vi.fn(),
      updateMany: vi.fn(),
      findFirst: vi.fn(),
    },
    athleteAdvisor: { create: vi.fn() },
    athleteGuardian: { create: vi.fn() },
    athleteNote: { create: vi.fn() },
    document: { findMany: vi.fn() },
  },
  withOrgScope: (orgId: string) => ({ organizationId: orgId }),
}));

// ── Auth mock ─────────────────────────────────────────────────────────────────
vi.mock("@/lib/auth", () => ({
  requireOrgAccess: vi.fn(),
}));

// ── Audit mock ────────────────────────────────────────────────────────────────
vi.mock("@/modules/audit/service", () => ({
  createAuditEvent: vi.fn(),
}));

// ── Logger mock ───────────────────────────────────────────────────────────────
vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { db } from "@/lib/database";
import * as auth from "@/lib/auth";
import * as auditService from "@/modules/audit/service";
import {
  createAthlete,
  getAthleteById,
  listAthletesForOrganization,
  addSchoolHistoryEntry,
  addAthleteAdvisor,
  addAthleteGuardian,
  addAthleteNote,
} from "@/modules/athletes/service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any;
const mockRequireOrgAccess = vi.mocked(auth.requireOrgAccess);
const mockCreateAudit = vi.mocked(auditService.createAuditEvent);

const ORG_A = "aaa00000-0000-0000-0000-000000000001";
const ORG_B = "bbb00000-0000-0000-0000-000000000002";
const USER_ID = "ccc00000-0000-0000-0000-000000000003";
const ATHLETE_ID = "ddd00000-0000-0000-0000-000000000004";

const advisorCtxA = {
  user: { userId: USER_ID, name: "Advisor A" },
  orgId: ORG_A,
  role: "ADVISOR" as const,
};

const baseAthleteRow = {
  id: ATHLETE_ID,
  organizationId: ORG_A,
  firstName: "Marcus",
  lastName: "Webb",
  sport: "Football",
  position: "WR",
  eligibilityStatus: "ACTIVE",
  createdAt: new Date(),
};

const detailAthleteRow = {
  ...baseAthleteRow,
  dateOfBirth: null,
  createdById: USER_ID,
  updatedAt: new Date(),
  schoolHistories: [],
  advisors: [],
  guardians: [],
  notes: [],
  documents: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockCreateAudit.mockResolvedValue(undefined);
});

// ─── Create + read round-trip ─────────────────────────────────────────────────

describe("athlete create and read", () => {
  it("creates an athlete in ORG_A and reads it back with org isolation", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA as never);
    mockDb.athlete.create.mockResolvedValueOnce(baseAthleteRow as never);

    const created = await createAthlete({
      orgId: ORG_A,
      firstName: "Marcus",
      lastName: "Webb",
      sport: "Football",
      eligibilityStatus: "ACTIVE",
    });

    expect(created.orgId).toBe(ORG_A);
    expect(mockDb.athlete.create).toHaveBeenCalledOnce();

    const createCall = mockDb.athlete.create.mock.calls[0][0];
    expect(createCall.data.organizationId).toBe(ORG_A);

    // Reading back from the same org should succeed.
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA as never);
    mockDb.athlete.findFirst.mockResolvedValueOnce(detailAthleteRow as never);

    const found = await getAthleteById(ORG_A, ATHLETE_ID);
    expect(found).not.toBeNull();
    expect(found!.id).toBe(ATHLETE_ID);

    const findCall = mockDb.athlete.findFirst.mock.calls[0][0];
    expect(findCall.where.organizationId).toBe(ORG_A);
  });

  it("ORG_B cannot see ORG_A athletes — query is org-scoped", async () => {
    const viewerCtxB = {
      user: { userId: USER_ID, name: "Viewer B" },
      orgId: ORG_B,
      role: "VIEWER" as const,
    };
    mockRequireOrgAccess.mockResolvedValueOnce(viewerCtxB as never);
    // DB correctly returns null because organizationId filter would not match.
    mockDb.athlete.findFirst.mockResolvedValueOnce(null);

    const found = await getAthleteById(ORG_B, ATHLETE_ID);
    expect(found).toBeNull();

    // Verify the query included ORG_B's organizationId, not ORG_A's.
    const findCall = mockDb.athlete.findFirst.mock.calls[0][0];
    expect(findCall.where.organizationId).toBe(ORG_B);
  });
});

// ─── Audit emission ────────────────────────────────────────────────────────────

describe("audit events are emitted for each mutation", () => {
  it("emits athlete.created on createAthlete", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA as never);
    mockDb.athlete.create.mockResolvedValueOnce(baseAthleteRow as never);

    await createAthlete({
      orgId: ORG_A,
      firstName: "Marcus",
      lastName: "Webb",
      sport: "Football",
      eligibilityStatus: "ACTIVE",
    });

    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "athlete.created",
        orgId: ORG_A,
        entityType: "Athlete",
        actorUserId: USER_ID,
      }),
    );
  });

  it("emits athlete.school-history.added on addSchoolHistoryEntry", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA as never);
    mockDb.athlete.findFirst.mockResolvedValueOnce(detailAthleteRow as never);
    const fakeHistory = {
      id: "sh-001",
      institution: "State U",
      startDate: new Date(),
      endDate: null,
      transferType: null,
      notes: null,
      createdAt: new Date(),
    };
    mockDb.schoolHistory.create.mockResolvedValueOnce(fakeHistory as never);

    await addSchoolHistoryEntry({
      orgId: ORG_A,
      athleteId: ATHLETE_ID,
      institution: "State U",
      startDate: new Date(),
    });

    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "athlete.school-history.added" }),
    );
  });

  it("emits athlete.advisor.added on addAthleteAdvisor", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA as never);
    mockDb.athlete.findFirst.mockResolvedValueOnce(detailAthleteRow as never);
    mockDb.athleteAdvisor.create.mockResolvedValueOnce({
      id: "adv-001",
      userId: null,
      name: "Pat",
      relationship: "Agent",
      contactEmail: null,
      contactPhone: null,
      createdAt: new Date(),
    } as never);

    await addAthleteAdvisor({
      orgId: ORG_A,
      athleteId: ATHLETE_ID,
      name: "Pat",
      relationship: "Agent",
    });

    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "athlete.advisor.added" }),
    );
  });

  it("emits athlete.guardian.added on addAthleteGuardian", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA as never);
    mockDb.athlete.findFirst.mockResolvedValueOnce(detailAthleteRow as never);
    mockDb.athleteGuardian.create.mockResolvedValueOnce({
      id: "grd-001",
      userId: null,
      name: "Mom",
      relationship: "Parent",
      contactEmail: null,
      contactPhone: null,
      createdAt: new Date(),
    } as never);

    await addAthleteGuardian({
      orgId: ORG_A,
      athleteId: ATHLETE_ID,
      name: "Mom",
      relationship: "Parent",
    });

    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "athlete.guardian.added" }),
    );
  });

  it("emits athlete.note.added on addAthleteNote", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA as never);
    mockDb.athlete.findFirst.mockResolvedValueOnce(detailAthleteRow as never);
    mockDb.athleteNote.create.mockResolvedValueOnce({
      id: "note-001",
      body: "Great athlete.",
      authorId: USER_ID,
      createdAt: new Date(),
    } as never);

    await addAthleteNote({
      orgId: ORG_A,
      athleteId: ATHLETE_ID,
      body: "Great athlete.",
    });

    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "athlete.note.added" }),
    );
  });
});

// ─── Permission enforcement ───────────────────────────────────────────────────

describe("permission enforcement", () => {
  it("createAthlete is denied for a VIEWER role", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(
      new ForbiddenError("Role VIEWER cannot perform athlete:create"),
    );

    await expect(
      createAthlete({
        orgId: ORG_A,
        firstName: "X",
        lastName: "Y",
        sport: "Football",
        eligibilityStatus: "ACTIVE",
      }),
    ).rejects.toThrow(ForbiddenError);

    expect(mockDb.athlete.create).not.toHaveBeenCalled();
    expect(mockCreateAudit).not.toHaveBeenCalled();
  });

  it("listAthletesForOrganization is denied for ATHLETE role", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(
      new ForbiddenError("Role ATHLETE cannot perform athlete:read via this path"),
    );

    await expect(listAthletesForOrganization(ORG_A)).rejects.toThrow(
      ForbiddenError,
    );
    expect(mockDb.athlete.findMany).not.toHaveBeenCalled();
  });

  it("addSchoolHistoryEntry is denied for a REVIEWER role", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(
      new ForbiddenError("athlete:update requires ADVISOR"),
    );

    await expect(
      addSchoolHistoryEntry({
        orgId: ORG_A,
        athleteId: ATHLETE_ID,
        institution: "U of X",
        startDate: new Date(),
      }),
    ).rejects.toThrow(ForbiddenError);

    expect(mockDb.schoolHistory.create).not.toHaveBeenCalled();
  });
});

// ─── Not-found cases ──────────────────────────────────────────────────────────

describe("not-found handling", () => {
  it("addSchoolHistoryEntry throws NotFoundError when athlete is in a different org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA as never);
    // Simulate org-scoped query returning null because the athlete belongs to another org.
    mockDb.athlete.findFirst.mockResolvedValueOnce(null);

    await expect(
      addSchoolHistoryEntry({
        orgId: ORG_A,
        athleteId: "other-org-athlete",
        institution: "State U",
        startDate: new Date(),
      }),
    ).rejects.toThrow(NotFoundError);

    expect(mockDb.schoolHistory.create).not.toHaveBeenCalled();
  });
});

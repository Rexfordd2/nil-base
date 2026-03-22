import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";

// ── Mock the queries layer ──────────────────────────────────────────────────
vi.mock("@/modules/athletes/queries", () => ({
  findAthletesByOrg: vi.fn(),
  findAthleteById: vi.fn(),
  insertAthlete: vi.fn(),
  updateAthleteRecord: vi.fn(),
  insertSchoolHistory: vi.fn(),
  updateSchoolHistoryRecord: vi.fn(),
  insertAthleteAdvisor: vi.fn(),
  insertAthleteGuardian: vi.fn(),
  insertAthleteNote: vi.fn(),
  findAthleteDocuments: vi.fn(),
}));

// ── Mock the auth adapter ───────────────────────────────────────────────────
vi.mock("@/lib/auth", () => ({
  requireOrgAccess: vi.fn(),
}));

// ── Mock the audit service ──────────────────────────────────────────────────
vi.mock("@/modules/audit/service", () => ({
  createAuditEvent: vi.fn(),
}));

// ── Mock the observability logger ───────────────────────────────────────────
vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import {
  createAthlete,
  updateAthlete,
  getAthleteById,
  listAthletesForOrganization,
  addSchoolHistoryEntry,
  addAthleteAdvisor,
  addAthleteGuardian,
  addAthleteNote,
  listAthleteDocuments,
} from "@/modules/athletes/service";
import * as queries from "@/modules/athletes/queries";
import * as auth from "@/lib/auth";
import * as auditService from "@/modules/audit/service";

// ── Typed mocks ─────────────────────────────────────────────────────────────
const mockRequireOrgAccess = vi.mocked(auth.requireOrgAccess);
const mockFindAthletesByOrg = vi.mocked(queries.findAthletesByOrg);
const mockFindAthleteById = vi.mocked(queries.findAthleteById);
const mockInsertAthlete = vi.mocked(queries.insertAthlete);
const mockUpdateAthleteRecord = vi.mocked(queries.updateAthleteRecord);
const mockInsertSchoolHistory = vi.mocked(queries.insertSchoolHistory);
const mockInsertAthleteAdvisor = vi.mocked(queries.insertAthleteAdvisor);
const mockInsertAthleteGuardian = vi.mocked(queries.insertAthleteGuardian);
const mockInsertAthleteNote = vi.mocked(queries.insertAthleteNote);
const mockFindAthleteDocuments = vi.mocked(queries.findAthleteDocuments);
const mockCreateAudit = vi.mocked(auditService.createAuditEvent);

// ── Fixtures ─────────────────────────────────────────────────────────────────
const ORG_ID = "aaa00000-0000-0000-0000-000000000001";
const USER_ID = "bbb00000-0000-0000-0000-000000000002";
const ATHLETE_ID = "ccc00000-0000-0000-0000-000000000003";
const ADVISOR_CTX = { user: { userId: USER_ID, name: "Test Advisor" }, orgId: ORG_ID, role: "ADVISOR" as const };
const VIEWER_CTX = { user: { userId: USER_ID, name: "Test Viewer" }, orgId: ORG_ID, role: "VIEWER" as const };

const fakeAthlete = {
  id: ATHLETE_ID,
  organizationId: ORG_ID,
  firstName: "Jordan",
  lastName: "Smith",
  sport: "Football",
  position: "QB",
  eligibilityStatus: "ACTIVE" as const,
  createdAt: new Date("2026-01-01"),
};

const fakeAthleteDetail = {
  ...fakeAthlete,
  dateOfBirth: null,
  createdById: USER_ID,
  updatedAt: new Date("2026-01-01"),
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

// ─── createAthlete ────────────────────────────────────────────────────────────

describe("createAthlete", () => {
  it("inserts athlete and emits athlete.created audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);
    mockInsertAthlete.mockResolvedValueOnce(fakeAthlete as never);

    const result = await createAthlete({
      orgId: ORG_ID,
      firstName: "Jordan",
      lastName: "Smith",
      sport: "Football",
      eligibilityStatus: "ACTIVE",
    });

    expect(mockInsertAthlete).toHaveBeenCalledOnce();
    expect(mockInsertAthlete).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        firstName: "Jordan",
        lastName: "Smith",
        sport: "Football",
        eligibilityStatus: "ACTIVE",
        createdById: USER_ID,
      }),
    );
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "athlete.created", entityType: "Athlete" }),
    );
    expect(result.id).toBe(ATHLETE_ID);
    expect(result.orgId).toBe(ORG_ID);
  });

  it("throws ValidationError for missing required fields", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);

    await expect(
      createAthlete({
        orgId: ORG_ID,
        firstName: "",
        lastName: "Smith",
        sport: "Football",
        eligibilityStatus: "ACTIVE",
      }),
    ).rejects.toThrow(ValidationError);

    expect(mockInsertAthlete).not.toHaveBeenCalled();
  });

  it("throws ValidationError for invalid eligibility status", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);

    await expect(
      createAthlete({
        orgId: ORG_ID,
        firstName: "Jordan",
        lastName: "Smith",
        sport: "Football",
        eligibilityStatus: "INVALID_STATUS" as never,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("throws ForbiddenError when requireOrgAccess rejects (VIEWER cannot create)", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(
      new ForbiddenError("athlete:create requires ADVISOR or higher"),
    );

    await expect(
      createAthlete({
        orgId: ORG_ID,
        firstName: "Jordan",
        lastName: "Smith",
        sport: "Football",
        eligibilityStatus: "ACTIVE",
      }),
    ).rejects.toThrow(ForbiddenError);

    expect(mockInsertAthlete).not.toHaveBeenCalled();
  });

  it("does not emit audit event when insert fails", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);
    mockInsertAthlete.mockRejectedValueOnce(new Error("DB write failed"));

    await expect(
      createAthlete({
        orgId: ORG_ID,
        firstName: "Jordan",
        lastName: "Smith",
        sport: "Football",
        eligibilityStatus: "ACTIVE",
      }),
    ).rejects.toThrow("DB write failed");

    expect(mockCreateAudit).not.toHaveBeenCalled();
  });
});

// ─── updateAthlete ────────────────────────────────────────────────────────────

describe("updateAthlete", () => {
  it("updates athlete and emits athlete.updated with before/after state", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);
    mockFindAthleteById.mockResolvedValueOnce(fakeAthleteDetail as never);
    const updatedRow = { ...fakeAthlete, sport: "Basketball" };
    mockUpdateAthleteRecord.mockResolvedValueOnce(updatedRow as never);

    const result = await updateAthlete(ORG_ID, ATHLETE_ID, {
      sport: "Basketball",
    });

    expect(mockUpdateAthleteRecord).toHaveBeenCalledWith(
      ATHLETE_ID,
      ORG_ID,
      expect.objectContaining({ sport: "Basketball" }),
    );
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "athlete.updated",
        before: expect.objectContaining({ sport: "Football" }),
        after: expect.objectContaining({ sport: "Basketball" }),
      }),
    );
    expect(result.sport).toBe("Basketball");
  });

  it("throws NotFoundError when athlete does not exist in the org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);
    mockFindAthleteById.mockResolvedValueOnce(null);

    await expect(
      updateAthlete(ORG_ID, ATHLETE_ID, { sport: "Basketball" }),
    ).rejects.toThrow(NotFoundError);

    expect(mockUpdateAthleteRecord).not.toHaveBeenCalled();
  });

  it("throws ForbiddenError when caller lacks athlete:update permission", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(
      new ForbiddenError("athlete:update requires ADVISOR"),
    );

    await expect(
      updateAthlete(ORG_ID, ATHLETE_ID, { sport: "Basketball" }),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── getAthleteById ───────────────────────────────────────────────────────────

describe("getAthleteById", () => {
  it("returns athlete detail when found in the org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(VIEWER_CTX as never);
    mockFindAthleteById.mockResolvedValueOnce(fakeAthleteDetail as never);

    const result = await getAthleteById(ORG_ID, ATHLETE_ID);

    expect(result).not.toBeNull();
    expect(result!.id).toBe(ATHLETE_ID);
    expect(result!.schoolHistories).toHaveLength(0);
  });

  it("returns null when athlete ID does not exist in the org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(VIEWER_CTX as never);
    mockFindAthleteById.mockResolvedValueOnce(null);

    const result = await getAthleteById(ORG_ID, "nonexistent-id");
    expect(result).toBeNull();
  });

  it("throws ForbiddenError when caller lacks athlete:read permission", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(
      new ForbiddenError("athlete:read requires VIEWER"),
    );

    await expect(getAthleteById(ORG_ID, ATHLETE_ID)).rejects.toThrow(
      ForbiddenError,
    );
  });
});

// ─── listAthletesForOrganization ─────────────────────────────────────────────

describe("listAthletesForOrganization", () => {
  it("returns mapped list of athletes for the org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(VIEWER_CTX as never);
    mockFindAthletesByOrg.mockResolvedValueOnce([fakeAthlete] as never);

    const results = await listAthletesForOrganization(ORG_ID);

    expect(results).toHaveLength(1);
    expect(results[0]!.id).toBe(ATHLETE_ID);
    expect(mockFindAthletesByOrg).toHaveBeenCalledWith(ORG_ID);
  });

  it("returns empty array when org has no athletes", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(VIEWER_CTX as never);
    mockFindAthletesByOrg.mockResolvedValueOnce([]);

    const results = await listAthletesForOrganization(ORG_ID);
    expect(results).toHaveLength(0);
  });

  it("throws ForbiddenError for permission denial (ATHLETE role cannot list)", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(
      new ForbiddenError("athlete:read denied"),
    );

    await expect(listAthletesForOrganization(ORG_ID)).rejects.toThrow(
      ForbiddenError,
    );
  });
});

// ─── addSchoolHistoryEntry ────────────────────────────────────────────────────

describe("addSchoolHistoryEntry", () => {
  it("inserts school history and emits athlete.school-history.added audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);
    mockFindAthleteById.mockResolvedValueOnce(fakeAthleteDetail as never);
    const fakeHistory = {
      id: "sh-001",
      institution: "State University",
      startDate: new Date("2022-08-01"),
      endDate: null,
      transferType: null,
      notes: null,
      createdAt: new Date(),
    };
    mockInsertSchoolHistory.mockResolvedValueOnce(fakeHistory as never);

    const result = await addSchoolHistoryEntry({
      orgId: ORG_ID,
      athleteId: ATHLETE_ID,
      institution: "State University",
      startDate: new Date("2022-08-01"),
    });

    expect(mockInsertSchoolHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        athleteId: ATHLETE_ID,
        institution: "State University",
      }),
    );
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "athlete.school-history.added" }),
    );
    expect(result.institution).toBe("State University");
  });

  it("throws NotFoundError when athlete does not belong to the org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);
    mockFindAthleteById.mockResolvedValueOnce(null);

    await expect(
      addSchoolHistoryEntry({
        orgId: ORG_ID,
        athleteId: "other-org-athlete",
        institution: "State University",
        startDate: new Date(),
      }),
    ).rejects.toThrow(NotFoundError);

    expect(mockInsertSchoolHistory).not.toHaveBeenCalled();
  });

  it("throws ValidationError when institution is empty", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);

    await expect(
      addSchoolHistoryEntry({
        orgId: ORG_ID,
        athleteId: ATHLETE_ID,
        institution: "",
        startDate: new Date(),
      }),
    ).rejects.toThrow(ValidationError);
  });
});

// ─── addAthleteAdvisor ────────────────────────────────────────────────────────

describe("addAthleteAdvisor", () => {
  it("inserts advisor and emits athlete.advisor.added audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);
    mockFindAthleteById.mockResolvedValueOnce(fakeAthleteDetail as never);
    const fakeAdvisor = {
      id: "adv-001",
      userId: null,
      name: "Pat Williams",
      relationship: "Primary Agent",
      contactEmail: "pat@agency.com",
      contactPhone: null,
      createdAt: new Date(),
    };
    mockInsertAthleteAdvisor.mockResolvedValueOnce(fakeAdvisor as never);

    const result = await addAthleteAdvisor({
      orgId: ORG_ID,
      athleteId: ATHLETE_ID,
      name: "Pat Williams",
      relationship: "Primary Agent",
      contactEmail: "pat@agency.com",
    });

    expect(mockInsertAthleteAdvisor).toHaveBeenCalledOnce();
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "athlete.advisor.added" }),
    );
    expect(result.name).toBe("Pat Williams");
  });

  it("throws ValidationError for invalid contact email", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);

    await expect(
      addAthleteAdvisor({
        orgId: ORG_ID,
        athleteId: ATHLETE_ID,
        name: "Pat",
        relationship: "Agent",
        contactEmail: "not-an-email",
      }),
    ).rejects.toThrow(ValidationError);

    expect(mockInsertAthleteAdvisor).not.toHaveBeenCalled();
  });
});

// ─── addAthleteGuardian ───────────────────────────────────────────────────────

describe("addAthleteGuardian", () => {
  it("inserts guardian and emits athlete.guardian.added audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);
    mockFindAthleteById.mockResolvedValueOnce(fakeAthleteDetail as never);
    const fakeGuardian = {
      id: "grd-001",
      userId: null,
      name: "Carol Smith",
      relationship: "Parent",
      contactEmail: null,
      contactPhone: "555-1234",
      createdAt: new Date(),
    };
    mockInsertAthleteGuardian.mockResolvedValueOnce(fakeGuardian as never);

    const result = await addAthleteGuardian({
      orgId: ORG_ID,
      athleteId: ATHLETE_ID,
      name: "Carol Smith",
      relationship: "Parent",
      contactPhone: "555-1234",
    });

    expect(mockInsertAthleteGuardian).toHaveBeenCalledOnce();
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "athlete.guardian.added" }),
    );
    expect(result.name).toBe("Carol Smith");
  });
});

// ─── addAthleteNote ───────────────────────────────────────────────────────────

describe("addAthleteNote", () => {
  it("inserts note and emits athlete.note.added audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);
    mockFindAthleteById.mockResolvedValueOnce(fakeAthleteDetail as never);
    const fakeNote = {
      id: "note-001",
      body: "Excellent combine stats this spring.",
      authorId: USER_ID,
      createdAt: new Date(),
    };
    mockInsertAthleteNote.mockResolvedValueOnce(fakeNote as never);

    const result = await addAthleteNote({
      orgId: ORG_ID,
      athleteId: ATHLETE_ID,
      body: "Excellent combine stats this spring.",
    });

    expect(mockInsertAthleteNote).toHaveBeenCalledWith(
      expect.objectContaining({ authorId: USER_ID }),
    );
    expect(mockCreateAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "athlete.note.added" }),
    );
    expect(result.body).toBe("Excellent combine stats this spring.");
    expect(result.authorId).toBe(USER_ID);
  });

  it("throws ValidationError when note body is empty", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(ADVISOR_CTX as never);

    await expect(
      addAthleteNote({ orgId: ORG_ID, athleteId: ATHLETE_ID, body: "" }),
    ).rejects.toThrow(ValidationError);
  });
});

// ─── listAthleteDocuments ─────────────────────────────────────────────────────

describe("listAthleteDocuments", () => {
  it("returns mapped document list for the athlete", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(VIEWER_CTX as never);
    const fakeDoc = {
      id: "doc-001",
      filename: "contract.pdf",
      mimeType: "application/pdf",
      sizeBytes: 102400,
      extractionStatus: "PENDING",
      uploadedById: USER_ID,
      createdAt: new Date(),
    };
    mockFindAthleteDocuments.mockResolvedValueOnce([fakeDoc] as never);

    const docs = await listAthleteDocuments(ORG_ID, ATHLETE_ID);

    expect(docs).toHaveLength(1);
    expect(docs[0]!.filename).toBe("contract.pdf");
    expect(mockFindAthleteDocuments).toHaveBeenCalledWith(ATHLETE_ID, ORG_ID);
  });

  it("throws ForbiddenError when caller lacks athlete:read", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(
      new ForbiddenError("athlete:read denied"),
    );

    await expect(listAthleteDocuments(ORG_ID, ATHLETE_ID)).rejects.toThrow(
      ForbiddenError,
    );
  });
});

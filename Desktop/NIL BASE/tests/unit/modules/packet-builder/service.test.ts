/**
 * Unit tests: packet-builder service.
 *
 * Verifies:
 * - Org isolation: packets from org A are not accessible from org B.
 * - Versioning: second generate call creates version 2 and preserves version 1.
 * - canGeneratePacket denial reasons: missing documents, open HIGH/CRITICAL issues.
 * - Deterministic buildPacketSummary output (athlete + deal fields correctly assembled).
 * - Deterministic buildEvidenceChecklist (present/missing/blocking buckets).
 * - generatePacket emits audit events (packet.generated and packet.regenerated).
 * - generatePacket throws and emits packet.generation.denied when gate fails.
 * - hasPacketForDeal returns correct boolean.
 * - markPacketExported emits packet.exported audit event.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";

// ── DB mock ───────────────────────────────────────────────────────────────────
vi.mock("@/lib/database", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db: any = {
    packet: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    deal: { findFirst: vi.fn() },
    athlete: { findFirst: vi.fn() },
    auditEvent: { create: vi.fn() },
    outboxEvent: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    $transaction: async (fn: (tx: typeof db) => unknown) => fn(db),
  };
  return {
    db,
    withOrgScope: (orgId: string) => ({ organizationId: orgId }),
  };
});

// ── Auth mock ─────────────────────────────────────────────────────────────────
vi.mock("@/lib/auth", () => ({ requireOrgAccess: vi.fn() }));

// ── Audit mock ────────────────────────────────────────────────────────────────
vi.mock("@/modules/audit", () => ({
  createAuditEvent: vi.fn(),
}));

vi.mock("@/lib/jobs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/jobs")>();
  return { ...actual, scheduleOutboxDispatch: vi.fn() };
});

vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { db } from "@/lib/database";
import * as auth from "@/lib/auth";
import * as auditModule from "@/modules/audit";
import {
  generatePacket,
  getLatestPacketForDeal,
  listPacketsForDeal,
  hasPacketForDeal,
  markPacketExported,
  canGeneratePacket,
  buildPacketSummary,
  buildEvidenceChecklist,
} from "@/modules/packet-builder/service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any;
const mockRequireOrgAccess = vi.mocked(auth.requireOrgAccess);
const mockCreateAudit = vi.mocked(auditModule.createAuditEvent);

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ORG_A = "aaa00000-0000-0000-0000-000000000001";
const ORG_B = "bbb00000-0000-0000-0000-000000000002";
const USER_ID = "ccc00000-0000-0000-0000-000000000003";
const DEAL_ID = "ddd00000-0000-0000-0000-000000000004";
const ATHLETE_ID = "eee00000-0000-0000-0000-000000000005";
const PACKET_ID = "fff00000-0000-0000-0000-000000000006";

const advisorCtx = {
  user: { userId: USER_ID },
  orgId: ORG_A,
  role: "ADVISOR",
};

const baseDeal = {
  id: DEAL_ID,
  organizationId: ORG_A,
  athleteId: ATHLETE_ID,
  title: "Nike Q3",
  category: "ENDORSEMENT",
  status: "REVIEW",
  sourceTag: "MANUAL",
  counterpartyName: "Nike Inc.",
  counterpartyType: "Brand",
  compensationValue: { toNumber: () => 5000 },
  compensationStructure: "FLAT_FEE",
  startDate: new Date("2026-01-01"),
  endDate: new Date("2026-12-31"),
  dueDate: null,
  assignedReviewerId: null,
  createdById: USER_ID,
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-01"),
  deliverables: [
    {
      id: "del1",
      title: "Social post",
      dueDate: null,
      completionState: "PENDING",
      createdAt: new Date(),
    },
  ],
  documents: [
    {
      id: "doc1",
      filename: "contract.pdf",
      mimeType: "application/pdf",
      sizeBytes: 2048,
      extractionStatus: "DONE",
      uploadedById: USER_ID,
      createdAt: new Date(),
    },
  ],
  revisions: [{ revisionNumber: 2 }],
  riskIssues: [],
  _count: { parties: 1 },
};

const baseAthlete = {
  id: ATHLETE_ID,
  firstName: "Levi",
  lastName: "James",
  sport: "Football",
  position: "QB",
  eligibilityStatus: "ACTIVE",
  schoolHistories: [{ institution: "State University" }],
};

const basePacketRow = {
  id: PACKET_ID,
  organizationId: ORG_A,
  dealId: DEAL_ID,
  version: 1,
  summary: null,
  summaryJson: { athlete: { fullName: "Levi James" } },
  evidenceChecklistJson: { isReady: true, present: [], missing: [], blocking: [], followUps: [] },
  manifestJson: { documents: [], totalCount: 0, snapshotAt: new Date().toISOString() },
  includedDocumentIds: ["doc1"],
  dealRevisionNumber: 2,
  generatedById: USER_ID,
  exportedAt: null,
  exportedByUserId: null,
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-01"),
};

beforeEach(() => {
  vi.resetAllMocks();
  mockCreateAudit.mockResolvedValue(undefined as never);
});

// ─── canGeneratePacket ────────────────────────────────────────────────────────

describe("canGeneratePacket", () => {
  it("allows generation when deal has documents and no blocking issues", async () => {
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDeal);
    mockDb.athlete.findFirst.mockResolvedValueOnce(baseAthlete);

    const result = await canGeneratePacket(ORG_A, DEAL_ID);
    expect(result.allowed).toBe(true);
  });

  it("denies when deal has no documents", async () => {
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDeal,
      documents: [],
    });
    mockDb.athlete.findFirst.mockResolvedValueOnce(baseAthlete);

    const result = await canGeneratePacket(ORG_A, DEAL_ID);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reasons.some((r) => r.includes("document"))).toBe(true);
    }
  });

  it("denies when deal not found (cross-org access)", async () => {
    mockDb.deal.findFirst.mockResolvedValueOnce(null);

    const result = await canGeneratePacket(ORG_B, DEAL_ID);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reasons[0]).toContain("not found");
    }
  });

  it("denies when open HIGH/CRITICAL risk issues remain", async () => {
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDeal,
      riskIssues: [
        {
          id: "issue1",
          type: "EXCLUSIVITY",
          severity: "HIGH",
          status: "OPEN",
          note: "Needs resolution",
          resolutionNote: null,
          createdAt: new Date(),
        },
      ],
    });
    mockDb.athlete.findFirst.mockResolvedValueOnce(baseAthlete);

    const result = await canGeneratePacket(ORG_A, DEAL_ID);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reasons.some((r) => r.includes("HIGH or CRITICAL"))).toBe(true);
    }
  });

  it("allows generation with resolved HIGH issue", async () => {
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDeal,
      riskIssues: [
        {
          id: "issue1",
          type: "EXCLUSIVITY",
          severity: "HIGH",
          status: "RESOLVED",
          note: null,
          resolutionNote: "Resolved",
          createdAt: new Date(),
        },
      ],
    });
    mockDb.athlete.findFirst.mockResolvedValueOnce(baseAthlete);

    const result = await canGeneratePacket(ORG_A, DEAL_ID);
    expect(result.allowed).toBe(true);
  });
});

// ─── generatePacket ───────────────────────────────────────────────────────────

describe("generatePacket", () => {
  it("generates version 1 for a new deal and emits packet.generated", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx as never);
    // canGeneratePacket fetches deal + athlete, then generatePacket fetches them again
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDeal);
    mockDb.athlete.findFirst.mockResolvedValueOnce(baseAthlete);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDeal);
    mockDb.athlete.findFirst.mockResolvedValueOnce(baseAthlete);
    mockDb.packet.count.mockResolvedValueOnce(0);
    mockDb.packet.findFirst.mockResolvedValueOnce(null);
    mockDb.packet.create.mockResolvedValueOnce(basePacketRow);

    const packet = await generatePacket({ orgId: ORG_A, dealId: DEAL_ID });

    expect(packet.version).toBe(1);
    expect(packet.orgId).toBe(ORG_A);
    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "packet.generated" }),
      }),
    );
  });

  it("generates version 2 on regeneration and emits packet.regenerated", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx as never);
    // canGeneratePacket fetches deal + athlete, then generatePacket fetches them again
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDeal);
    mockDb.athlete.findFirst.mockResolvedValueOnce(baseAthlete);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDeal);
    mockDb.athlete.findFirst.mockResolvedValueOnce(baseAthlete);
    // existingCount > 0 → regeneration
    mockDb.packet.count.mockResolvedValueOnce(1);
    // getNextPacketVersion
    mockDb.packet.findFirst.mockResolvedValueOnce({ version: 1 });
    mockDb.packet.create.mockResolvedValueOnce({ ...basePacketRow, version: 2 });

    const packet = await generatePacket({ orgId: ORG_A, dealId: DEAL_ID });

    expect(packet.version).toBe(2);
    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "packet.regenerated" }),
      }),
    );
  });

  it("throws ValidationError and emits packet.generation.denied when gate fails", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx as never);
    // deal has no documents → canGeneratePacket returns denied (only 1 fetch needed — gate blocks early)
    mockDb.deal.findFirst.mockResolvedValueOnce({ ...baseDeal, documents: [] });
    mockDb.athlete.findFirst.mockResolvedValueOnce(baseAthlete);

    await expect(
      generatePacket({ orgId: ORG_A, dealId: DEAL_ID }),
    ).rejects.toThrow(ValidationError);

    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "packet.generation.denied" }),
      }),
    );
  });

  it("enforces packet:generate permission", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(new ForbiddenError());

    await expect(
      generatePacket({ orgId: ORG_A, dealId: DEAL_ID }),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── Versioning preservation ──────────────────────────────────────────────────

describe("listPacketsForDeal", () => {
  it("returns all packet versions in descending version order", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx as never);
    mockDb.packet.findMany.mockResolvedValueOnce([
      { ...basePacketRow, version: 3 },
      { ...basePacketRow, id: "pkt2", version: 2 },
      { ...basePacketRow, id: "pkt1", version: 1 },
    ]);

    const packets = await listPacketsForDeal({ orgId: ORG_A, dealId: DEAL_ID });

    expect(packets).toHaveLength(3);
    expect(packets[0]!.version).toBe(3);
    expect(packets[1]!.version).toBe(2);
    expect(packets[2]!.version).toBe(1);
  });
});

// ─── getLatestPacketForDeal ───────────────────────────────────────────────────

describe("getLatestPacketForDeal", () => {
  it("returns null when no packet exists", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx as never);
    mockDb.packet.findFirst.mockResolvedValueOnce(null);

    const result = await getLatestPacketForDeal(ORG_A, DEAL_ID);
    expect(result).toBeNull();
  });

  it("returns null for a deal that belongs to a different org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce({
      ...advisorCtx,
      orgId: ORG_B,
    } as never);
    mockDb.packet.findFirst.mockResolvedValueOnce(null);

    const result = await getLatestPacketForDeal(ORG_B, DEAL_ID);
    expect(result).toBeNull();

    expect(mockDb.packet.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_B }),
      }),
    );
  });

  it("returns the latest version for the correct org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx as never);
    mockDb.packet.findFirst.mockResolvedValueOnce({ ...basePacketRow, version: 3 });

    const result = await getLatestPacketForDeal(ORG_A, DEAL_ID);
    expect(result?.version).toBe(3);
    expect(result?.orgId).toBe(ORG_A);
  });
});

// ─── hasPacketForDeal ─────────────────────────────────────────────────────────

describe("hasPacketForDeal", () => {
  it("returns false when no packet exists", async () => {
    mockDb.packet.count.mockResolvedValueOnce(0);
    expect(await hasPacketForDeal(ORG_A, DEAL_ID)).toBe(false);
  });

  it("returns true when at least one packet exists", async () => {
    mockDb.packet.count.mockResolvedValueOnce(2);
    expect(await hasPacketForDeal(ORG_A, DEAL_ID)).toBe(true);
  });
});

// ─── markPacketExported ───────────────────────────────────────────────────────

describe("markPacketExported", () => {
  it("updates exportedAt and emits packet.exported", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx as never);
    mockDb.packet.findFirst.mockResolvedValueOnce(basePacketRow);
    mockDb.packet.updateMany.mockResolvedValueOnce({ count: 1 });

    await markPacketExported({ orgId: ORG_A, packetId: PACKET_ID });

    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "packet.exported" }),
      }),
    );
  });

  it("throws NotFoundError if packet is not found", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx as never);
    mockDb.packet.findFirst.mockResolvedValueOnce(null);

    await expect(
      markPacketExported({ orgId: ORG_A, packetId: PACKET_ID }),
    ).rejects.toThrow(NotFoundError);
  });
});

// ─── buildPacketSummary ───────────────────────────────────────────────────────

describe("buildPacketSummary", () => {
  it("correctly maps athlete and deal fields into structured summary", () => {
    const summary = buildPacketSummary(
      // @ts-expect-error — using plain objects for test
      baseDeal,
      baseAthlete,
    );

    expect(summary.athlete.fullName).toBe("Levi James");
    expect(summary.athlete.sport).toBe("Football");
    expect(summary.athlete.currentSchool).toBe("State University");
    expect(summary.deal.title).toBe("Nike Q3");
    expect(summary.deal.category).toBe("ENDORSEMENT");
    expect(summary.deal.dealRevisionNumber).toBe(2);
    expect(summary.deliverables).toHaveLength(1);
    expect(summary.reviewerContext.openIssueCount).toBe(0);
  });

  it("handles deal with no revisions (dealRevisionNumber is null)", () => {
    const summary = buildPacketSummary(
      // @ts-expect-error — using plain objects for test
      { ...baseDeal, revisions: [] },
      baseAthlete,
    );
    expect(summary.deal.dealRevisionNumber).toBeNull();
  });
});

// ─── buildEvidenceChecklist ───────────────────────────────────────────────────

describe("buildEvidenceChecklist", () => {
  it("marks open HIGH issue as blocking", () => {
    const dealWithHighIssue = {
      ...baseDeal,
      riskIssues: [
        {
          id: "i1",
          type: "EXCLUSIVITY",
          severity: "HIGH",
          status: "OPEN",
          note: "Must resolve",
          resolutionNote: null,
          createdAt: new Date(),
        },
      ],
    };

    // @ts-expect-error — using plain objects for test
    const checklist = buildEvidenceChecklist(dealWithHighIssue);

    expect(checklist.isReady).toBe(false);
    expect(checklist.blocking.some((b) => b.code === "i_i1" || b.code.includes("i1"))).toBe(true);
  });

  it("marks open LOW issue as missing (not blocking)", () => {
    const dealWithLowIssue = {
      ...baseDeal,
      riskIssues: [
        {
          id: "i2",
          type: "FORMATTING",
          severity: "LOW",
          status: "OPEN",
          note: "Minor formatting",
          resolutionNote: null,
          createdAt: new Date(),
        },
      ],
    };

    // @ts-expect-error — using plain objects for test
    const checklist = buildEvidenceChecklist(dealWithLowIssue);

    expect(checklist.missing.some((m) => m.code.includes("i2"))).toBe(true);
    expect(checklist.blocking.some((b) => b.code.includes("i2"))).toBe(false);
  });

  it("marks resolved issue as present", () => {
    const dealWithResolved = {
      ...baseDeal,
      riskIssues: [
        {
          id: "i3",
          type: "EXCLUSIVITY",
          severity: "HIGH",
          status: "RESOLVED",
          note: null,
          resolutionNote: "Fixed",
          createdAt: new Date(),
        },
      ],
    };

    // @ts-expect-error — using plain objects for test
    const checklist = buildEvidenceChecklist(dealWithResolved);

    expect(checklist.present.some((p) => p.code.includes("i3"))).toBe(true);
    expect(checklist.isReady).toBe(true);
  });

  it("sets isReady:false when required completeness fields are missing", () => {
    const incompleteDeal = {
      ...baseDeal,
      counterpartyName: null,
      documents: [],
      deliverables: [],
      _count: { parties: 0 },
    };

    // @ts-expect-error — using plain objects for test
    const checklist = buildEvidenceChecklist(incompleteDeal);

    expect(checklist.isReady).toBe(false);
    expect(checklist.blocking.some((b) => b.code === "MISSING_COUNTERPARTY")).toBe(true);
    expect(checklist.blocking.some((b) => b.code === "MISSING_DOCUMENTS")).toBe(true);
  });
});

// ─── Org isolation (query scoping) ────────────────────────────────────────────

describe("Org isolation", () => {
  it("getLatestPacketForDeal query includes orgId in WHERE clause", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx as never);
    mockDb.packet.findFirst.mockResolvedValueOnce(null);

    await getLatestPacketForDeal(ORG_A, DEAL_ID);

    expect(mockDb.packet.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_A }),
      }),
    );
  });

  it("canGeneratePacket deal query uses orgId from caller, not body", async () => {
    // deal exists in ORG_A but caller queries with ORG_B → db returns null
    mockDb.deal.findFirst.mockResolvedValueOnce(null);

    const result = await canGeneratePacket(ORG_B, DEAL_ID);
    expect(result.allowed).toBe(false);

    expect(mockDb.deal.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_B }),
      }),
    );
  });
});

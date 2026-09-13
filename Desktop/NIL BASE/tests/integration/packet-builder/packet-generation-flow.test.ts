/**
 * Integration-style tests: packet generation end-to-end flow.
 *
 * These tests exercise the full packet-builder module with mocked DB and auth.
 * They verify that:
 * - A reviewed deal (no open issues, with documents) can produce a packet.
 * - Second generation creates version 2 and preserves version 1.
 * - Deal with open HIGH issues is blocked; denial audit event is emitted.
 * - Submission gating (canSubmitDeal) requires a packet to exist.
 * - Org A packets are not readable from Org B.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ValidationError } from "@/lib/errors";

// ── DB mock ───────────────────────────────────────────────────────────────────
vi.mock("@/lib/database", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db: any = {
    packet: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    deal: { findFirst: vi.fn() },
    athlete: { findFirst: vi.fn() },
    riskIssue: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    organizationMembership: { findUnique: vi.fn() },
    dealRevision: { findFirst: vi.fn() },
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

vi.mock("@/lib/auth", () => ({ requireOrgAccess: vi.fn() }));
vi.mock("@/modules/audit", () => ({
  createAuditEvent: vi.fn(),
  auditStatusChange: vi.fn(),
}));
vi.mock("@/lib/jobs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/jobs")>();
  return { ...actual, scheduleOutboxDispatch: vi.fn() };
});
vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

// ── Imports after mocks ───────────────────────────────────────────────────────
import { db } from "@/lib/database";
import { requireOrgAccess } from "@/lib/auth";
import {
  generatePacket,
  getLatestPacketForDeal,
  listPacketsForDeal,
  hasPacketForDeal,
  canGeneratePacket,
} from "@/modules/packet-builder/service";
import { canSubmitDeal } from "@/modules/review/service";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ORG_A = "aaa00000-0000-0000-0000-000000000001";
const ORG_B = "bbb00000-0000-0000-0000-000000000002";
const USER_ID = "ccc00000-0000-0000-0000-000000000003";
const DEAL_ID = "ddd00000-0000-0000-0000-000000000004";
const ATHLETE_ID = "eee00000-0000-0000-0000-000000000005";

const advisorCtx = { user: { userId: USER_ID }, orgId: ORG_A, role: "ADVISOR" };

const readyDealRow = {
  id: DEAL_ID,
  organizationId: ORG_A,
  athleteId: ATHLETE_ID,
  title: "Nike Q3",
  category: "ENDORSEMENT",
  status: "READY",
  sourceTag: "MANUAL",
  counterpartyName: "Nike Inc.",
  counterpartyType: null,
  compensationValue: 5000,
  compensationStructure: "FLAT_FEE",
  startDate: new Date("2026-01-01"),
  endDate: new Date("2026-12-31"),
  dueDate: null,
  assignedReviewerId: USER_ID,
  createdById: USER_ID,
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-01"),
  deliverables: [
    {
      id: "del1",
      title: "Intro post",
      dueDate: null,
      completionState: "PENDING",
      createdAt: new Date(),
    },
  ],
  documents: [
    {
      id: "doc1",
      filename: "agreement.pdf",
      mimeType: "application/pdf",
      sizeBytes: 4096,
      extractionStatus: "DONE",
      uploadedById: USER_ID,
      createdAt: new Date(),
    },
  ],
  revisions: [{ revisionNumber: 1 }],
  riskIssues: [],
  _count: { parties: 1 },
};

const athleteRow = {
  id: ATHLETE_ID,
  firstName: "Jordan",
  lastName: "Davis",
  sport: "Football",
  position: "WR",
  eligibilityStatus: "ACTIVE",
  schoolHistories: [{ institution: "State U" }],
};

function makePacketRow(version: number, id = version === 1 ? "fff00000-0000-0000-0000-000000000006" : "fff00000-0000-0000-0000-000000000007") {
  return {
    id,
    organizationId: ORG_A,
    dealId: DEAL_ID,
    version,
    summary: null,
    summaryJson: { athlete: {}, deal: {}, deliverables: [], issues: [], reviewerContext: {}, generatedAt: "" },
    evidenceChecklistJson: { isReady: true, present: [], missing: [], blocking: [], followUps: [] },
    manifestJson: { documents: [{ id: "doc1", filename: "agreement.pdf", mimeType: "application/pdf", sizeBytes: 4096, uploadedAt: "", extractionStatus: "DONE" }], totalCount: 1, snapshotAt: "" },
    includedDocumentIds: ["doc1"],
    dealRevisionNumber: 1,
    generatedById: USER_ID,
    exportedAt: null,
    exportedByUserId: null,
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
  };
}

// ─── gating read fixtures (review module) ─────────────────────────────────────

const completeDealForReview = {
  id: DEAL_ID,
  status: "READY",
  assignedReviewerId: null,
  counterpartyName: "Nike Inc.",
  category: "ENDORSEMENT",
  compensationStructure: "FLAT_FEE",
  compensationValue: 5000,
  startDate: new Date("2026-01-01"),
  endDate: new Date("2026-12-31"),
  dueDate: null,
  _count: { parties: 1, deliverables: 1, documents: 1 },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any;

beforeEach(() => {
  vi.resetAllMocks();
});

// ─── Happy path: generate version 1 ──────────────────────────────────────────

describe("Packet generation flow", () => {
  it("generates version 1 for a ready deal with no open issues", async () => {
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(advisorCtx as never);
    mockDb.deal.findFirst.mockResolvedValueOnce(readyDealRow);    // canGeneratePacket deal check
    mockDb.athlete.findFirst.mockResolvedValueOnce(athleteRow);   // canGeneratePacket athlete check
    mockDb.deal.findFirst.mockResolvedValueOnce(readyDealRow);    // service deal re-fetch
    mockDb.athlete.findFirst.mockResolvedValueOnce(athleteRow);   // service athlete re-fetch
    mockDb.packet.count.mockResolvedValueOnce(0);                 // no prior packets
    mockDb.packet.findFirst.mockResolvedValueOnce(null);          // getNextVersion → 0 existing
    mockDb.packet.create.mockResolvedValueOnce(makePacketRow(1));

    const packet = await generatePacket({ orgId: ORG_A, dealId: DEAL_ID });

    expect(packet.version).toBe(1);
    expect(packet.dealRevisionNumber).toBe(1);
    expect(packet.includedDocumentIds).toContain("doc1");
    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "packet.generated", entityType: "Packet" }),
      }),
    );
  });

  it("version 2 is created on regeneration; version 1 is preserved (findMany returns both)", async () => {
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(advisorCtx as never);
    mockDb.deal.findFirst.mockResolvedValueOnce(readyDealRow);
    mockDb.athlete.findFirst.mockResolvedValueOnce(athleteRow);
    mockDb.deal.findFirst.mockResolvedValueOnce(readyDealRow);
    mockDb.athlete.findFirst.mockResolvedValueOnce(athleteRow);
    mockDb.packet.count.mockResolvedValueOnce(1);                 // 1 prior packet
    mockDb.packet.findFirst.mockResolvedValueOnce({ version: 1 }); // getNextVersion → 2
    mockDb.packet.create.mockResolvedValueOnce(makePacketRow(2));

    const packet = await generatePacket({ orgId: ORG_A, dealId: DEAL_ID });

    expect(packet.version).toBe(2);
    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "packet.regenerated" }),
      }),
    );

    // Now list — both v1 and v2 are returned (preserved)
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(advisorCtx as never);
    mockDb.packet.findMany.mockResolvedValueOnce([
      makePacketRow(2),
      makePacketRow(1, "fff00000-0000-0000-0000-000000000006"),
    ]);

    const packets = await listPacketsForDeal({ orgId: ORG_A, dealId: DEAL_ID });
    expect(packets).toHaveLength(2);
    expect(packets[0]!.version).toBe(2);
    expect(packets[1]!.version).toBe(1);
  });

  it("blocks generation and emits denied event when open HIGH issue exists", async () => {
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(advisorCtx as never);
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...readyDealRow,
      riskIssues: [
        {
          id: "i1",
          type: "PAYMENT_TERMS",
          severity: "HIGH",
          status: "OPEN",
          note: "Missing indemnity clause",
          resolutionNote: null,
          createdAt: new Date(),
        },
      ],
    });
    mockDb.athlete.findFirst.mockResolvedValueOnce(athleteRow);

    await expect(
      generatePacket({ orgId: ORG_A, dealId: DEAL_ID }),
    ).rejects.toThrow(ValidationError);

    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "packet.generation.denied" }),
      }),
    );
  });
});

// ─── Submission gating requires packet ────────────────────────────────────────

describe("Submission gating: packet required", () => {
  it("canSubmitDeal returns denied when no packet has been generated", async () => {
    mockDb.deal.findFirst.mockResolvedValueOnce(completeDealForReview);
    mockDb.riskIssue.count.mockResolvedValueOnce(0);      // no blocking issues
    mockDb.packet.count.mockResolvedValueOnce(0);         // no packet exists

    const result = await canSubmitDeal(ORG_A, DEAL_ID);

    expect(result.allowed).toBe(false);
    expect(result.reasons.some((r) => r.includes("packet"))).toBe(true);
  });

  it("canSubmitDeal returns allowed once a packet exists", async () => {
    mockDb.deal.findFirst.mockResolvedValueOnce(completeDealForReview);
    mockDb.riskIssue.count.mockResolvedValueOnce(0);      // no blocking issues
    mockDb.packet.count.mockResolvedValueOnce(1);         // packet exists

    const result = await canSubmitDeal(ORG_A, DEAL_ID);

    expect(result.allowed).toBe(true);
    expect(result.reasons).toHaveLength(0);
  });
});

// ─── Org isolation ────────────────────────────────────────────────────────────

describe("Org isolation", () => {
  it("hasPacketForDeal scopes count query to organizationId", async () => {
    mockDb.packet.count.mockResolvedValueOnce(0);

    await hasPacketForDeal(ORG_A, DEAL_ID);

    expect(mockDb.packet.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_A }),
      }),
    );
  });

  it("canGeneratePacket uses orgId from caller to scope deal lookup", async () => {
    mockDb.deal.findFirst.mockResolvedValueOnce(null); // deal not found in ORG_B

    const result = await canGeneratePacket(ORG_B, DEAL_ID);

    expect(result.allowed).toBe(false);
    expect(mockDb.deal.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_B }),
      }),
    );
  });

  it("getLatestPacketForDeal does not return packets from other org", async () => {
    vi.mocked(requireOrgAccess).mockResolvedValueOnce({
      ...advisorCtx,
      orgId: ORG_B,
    } as never);
    mockDb.packet.findFirst.mockResolvedValueOnce(null); // packet in ORG_A not returned for ORG_B

    const result = await getLatestPacketForDeal(ORG_B, DEAL_ID);

    expect(result).toBeNull();
    expect(mockDb.packet.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_B }),
      }),
    );
  });
});

/**
 * Unit tests: deals service.
 *
 * Verifies permission enforcement, org isolation, completeness logic,
 * revision snapshot creation, valid/invalid workflow transitions, and
 * audit event emissions.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError, NotFoundError, ValidationError, InvalidTransitionError } from "@/lib/errors";

// ── DB mock ──────────────────────────────────────────────────────────────────
vi.mock("@/lib/database", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db: any = {
    deal: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    dealRevision: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    dealParty: { create: vi.fn() },
    deliverable: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    auditEvent: { create: vi.fn() },
    $transaction: async (fn: (tx: typeof db) => unknown) => fn(db),
  };
  return {
    db,
    withOrgScope: (orgId: string) => ({ organizationId: orgId }),
  };
});

// ── Auth mock ─────────────────────────────────────────────────────────────────
vi.mock("@/lib/auth", () => ({
  requireOrgAccess: vi.fn(),
}));

// ── Audit mock ────────────────────────────────────────────────────────────────
vi.mock("@/modules/audit", () => ({
  createAuditEvent: vi.fn(),
  auditStatusChange: vi.fn(),
}));

// ── Workflow mock ─────────────────────────────────────────────────────────────
vi.mock("@/modules/workflow", () => {
  const TRANSITIONS: Record<string, string[]> = {
    DRAFT: ["REVIEW"],
    REVIEW: ["NEEDS_INFO", "READY"],
    NEEDS_INFO: ["REVIEW"],
    READY: ["SUBMITTED"],
    SUBMITTED: ["REVISED", "CLOSED"],
    REVISED: ["REVIEW"],
    CLOSED: [],
  };
  return {
    isValidTransition: vi.fn((from: string, to: string) => TRANSITIONS[from]?.includes(to) ?? false),
    // deals/service.ts calls isValidTransitionWithConfig (the config-aware version).
    // Default implementation mirrors the static table so tests without explicit overrides
    // get realistic structural validation.
    isValidTransitionWithConfig: vi.fn((from: string, to: string) => TRANSITIONS[from]?.includes(to) ?? false),
    getAllowedNextStatuses: vi.fn(),
    VALID_TRANSITIONS: TRANSITIONS,
  };
});

// ── Review mock ───────────────────────────────────────────────────────────────
vi.mock("@/modules/review", () => ({
  canMarkDealReady: vi.fn(),
  canSubmitDeal: vi.fn(),
}));

// ── Logger mock ───────────────────────────────────────────────────────────────
vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { db } from "@/lib/database";
import * as auth from "@/lib/auth";
import * as workflowModule from "@/modules/workflow";
import * as reviewModule from "@/modules/review";
import {
  createDeal,
  getDealById,
  listDealsForAthlete,
  addDeliverable,
  transitionDealStatus,
  runCompletenessCheck,
} from "@/modules/deals/service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any;
const mockRequireOrgAccess = vi.mocked(auth.requireOrgAccess);
const mockIsValidTransition = vi.mocked(workflowModule.isValidTransition);
const mockCanMarkDealReady = vi.mocked(reviewModule.canMarkDealReady);
const mockCanSubmitDeal = vi.mocked(reviewModule.canSubmitDeal);

const ORG_A = "aaa00000-0000-0000-0000-000000000001";
const ORG_B = "bbb00000-0000-0000-0000-000000000002";
const USER_ID = "ccc00000-0000-0000-0000-000000000003";
const ATHLETE_ID = "ddd00000-0000-0000-0000-000000000004";
const DEAL_ID = "eee00000-0000-0000-0000-000000000005";

const advisorCtx = {
  user: {
    userId: USER_ID,
    clerkUserId: "clerk_advisor",
    email: "advisor@example.com",
    name: "Advisor",
    activeOrganizationId: ORG_A,
  },
  orgId: ORG_A,
  role: "ADVISOR" as const,
};

const baseDealRow = {
  id: DEAL_ID,
  organizationId: ORG_A,
  athleteId: ATHLETE_ID,
  title: "Nike Q3",
  category: "ENDORSEMENT",
  status: "DRAFT",
  sourceTag: "MANUAL",
  counterpartyName: "Nike Inc.",
  counterpartyType: "Brand",
  compensationValue: 5000,
  compensationStructure: "FLAT_FEE",
  startDate: new Date("2026-01-01"),
  endDate: new Date("2026-12-31"),
  dueDate: null,
  assignedReviewerId: null,
  createdById: USER_ID,
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-01"),
  parties: [],
  deliverables: [],
  documents: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  // Default: gating allows all transitions unless overridden by individual tests.
  mockCanMarkDealReady.mockResolvedValue({ allowed: true, reasons: [] });
  mockCanSubmitDeal.mockResolvedValue({ allowed: true, reasons: [] });
});

// ─── createDeal ───────────────────────────────────────────────────────────────

describe("createDeal", () => {
  it("creates a deal and emits audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.create.mockResolvedValueOnce({
      id: DEAL_ID,
      organizationId: ORG_A,
      athleteId: ATHLETE_ID,
      title: "Nike Q3",
      category: "ENDORSEMENT",
      status: "DRAFT",
      sourceTag: "MANUAL",
      counterpartyName: "Nike Inc.",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await createDeal({
      orgId: ORG_A,
      athleteId: ATHLETE_ID,
      title: "Nike Q3",
      category: "ENDORSEMENT",
      counterpartyName: "Nike Inc.",
      sourceTag: "MANUAL",
    });

    expect(result.id).toBe(DEAL_ID);
    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "deal.created", entityId: DEAL_ID }),
      }),
    );
  });

  it("rejects invalid UUID for athleteId", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);

    await expect(
      createDeal({
        orgId: ORG_A,
        athleteId: "not-a-uuid",
        title: "Test",
        category: "OTHER",
        counterpartyName: "Corp",
        sourceTag: "MANUAL",
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("enforces deal:create permission", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(new ForbiddenError());

    await expect(
      createDeal({
        orgId: ORG_A,
        athleteId: ATHLETE_ID,
        title: "Test",
        category: "OTHER",
        counterpartyName: "Corp",
        sourceTag: "MANUAL",
      }),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── getDealById ──────────────────────────────────────────────────────────────

describe("getDealById", () => {
  it("returns the deal for the correct org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDealRow);

    const deal = await getDealById(ORG_A, DEAL_ID);
    expect(deal?.id).toBe(DEAL_ID);
  });

  it("returns null when deal belongs to another org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce({
      ...advisorCtx,
      orgId: ORG_B,
    });
    mockDb.deal.findFirst.mockResolvedValueOnce(null);

    const deal = await getDealById(ORG_B, DEAL_ID);
    expect(deal).toBeNull();
  });

  it("enforces deal:read permission", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(new ForbiddenError());
    await expect(getDealById(ORG_A, DEAL_ID)).rejects.toThrow(ForbiddenError);
  });
});

// ─── listDealsForAthlete ──────────────────────────────────────────────────────

describe("listDealsForAthlete", () => {
  it("returns deals filtered to org and athlete", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findMany.mockResolvedValueOnce([
      {
        id: DEAL_ID,
        organizationId: ORG_A,
        athleteId: ATHLETE_ID,
        title: "Nike Q3",
        category: "ENDORSEMENT",
        status: "DRAFT",
        sourceTag: "MANUAL",
        counterpartyName: "Nike",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const deals = await listDealsForAthlete(ORG_A, ATHLETE_ID);
    expect(deals).toHaveLength(1);
    expect(deals[0]?.id).toBe(DEAL_ID);
  });
});

// ─── runCompletenessCheck ─────────────────────────────────────────────────────

describe("runCompletenessCheck", () => {
  it("returns complete when all required fields are present", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDealRow,
      counterpartyName: "Nike",
      documents: [{ id: "doc1", filename: "contract.pdf", mimeType: "application/pdf", sizeBytes: 1024, storageKey: "key", extractionStatus: "PENDING", uploadedById: USER_ID, createdAt: new Date() }],
    });

    const result = await runCompletenessCheck(ORG_A, DEAL_ID);
    expect(result.isComplete).toBe(true);
    expect(result.missingFields).toHaveLength(0);
  });

  it("flags missing counterparty", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDealRow,
      counterpartyName: null,
      parties: [],
      documents: [],
    });

    const result = await runCompletenessCheck(ORG_A, DEAL_ID);
    expect(result.missingFields).toContain("MISSING_COUNTERPARTY");
  });

  it("flags missing compensation value for non-in-kind structure", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDealRow,
      compensationStructure: "FLAT_FEE",
      compensationValue: null,
      documents: [],
    });

    const result = await runCompletenessCheck(ORG_A, DEAL_ID);
    expect(result.missingFields).toContain("MISSING_COMPENSATION_VALUE");
  });

  it("does not flag missing compensation value for IN_KIND structure", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDealRow,
      compensationStructure: "IN_KIND",
      compensationValue: null,
      documents: [{ id: "doc1", filename: "contract.pdf", mimeType: "application/pdf", sizeBytes: 1024, storageKey: "key", extractionStatus: "PENDING", uploadedById: USER_ID, createdAt: new Date() }],
    });

    const result = await runCompletenessCheck(ORG_A, DEAL_ID);
    expect(result.missingFields).not.toContain("MISSING_COMPENSATION_VALUE");
  });

  it("flags missing deliverables for SOCIAL_MEDIA category", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDealRow,
      category: "SOCIAL_MEDIA",
      deliverables: [],
      documents: [{ id: "doc1", filename: "contract.pdf", mimeType: "application/pdf", sizeBytes: 1024, storageKey: "key", extractionStatus: "PENDING", uploadedById: USER_ID, createdAt: new Date() }],
    });

    const result = await runCompletenessCheck(ORG_A, DEAL_ID);
    expect(result.missingFields).toContain("MISSING_DELIVERABLES");
  });

  it("throws NotFoundError when deal does not exist", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findFirst.mockResolvedValueOnce(null);

    await expect(runCompletenessCheck(ORG_A, DEAL_ID)).rejects.toThrow(NotFoundError);
  });
});

// ─── transitionDealStatus ─────────────────────────────────────────────────────

describe("transitionDealStatus", () => {
  it("transitions to a valid next status and creates revision", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockIsValidTransition.mockReturnValueOnce(true);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDealRow);
    mockDb.dealRevision.findFirst.mockResolvedValueOnce(null);
    mockDb.dealRevision.create.mockResolvedValueOnce({
      id: "rev1",
      revisionNumber: 1,
      snapshotJson: {},
      changedById: USER_ID,
      changeNote: null,
      createdAt: new Date(),
    });
    mockDb.deal.update.mockResolvedValueOnce({
      ...baseDealRow,
      status: "REVIEW",
    });

    const result = await transitionDealStatus(ORG_A, DEAL_ID, "REVIEW");
    expect(result.status).toBe("REVIEW");
    expect(mockDb.dealRevision.create).toHaveBeenCalledOnce();
  });

  it("rejects invalid transitions with InvalidTransitionError", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockIsValidTransition.mockReturnValueOnce(false);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDealRow);

    await expect(
      transitionDealStatus(ORG_A, DEAL_ID, "CLOSED"),
    ).rejects.toThrow(InvalidTransitionError);
  });

  it("throws NotFoundError when deal not found", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findFirst.mockResolvedValueOnce(null);

    await expect(
      transitionDealStatus(ORG_A, DEAL_ID, "REVIEW"),
    ).rejects.toThrow(NotFoundError);
  });
});

// ─── addDeliverable ───────────────────────────────────────────────────────────

describe("addDeliverable", () => {
  it("adds a deliverable and emits audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDealRow);
    mockDb.deliverable.create.mockResolvedValueOnce({
      id: "del1",
      title: "Instagram Post",
      dueDate: null,
      completionState: "PENDING",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await addDeliverable({
      orgId: ORG_A,
      dealId: DEAL_ID,
      title: "Instagram Post",
    });

    expect(result.title).toBe("Instagram Post");
    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "deliverable.added" }),
      }),
    );
  });

  it("enforces deal:update permission", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(new ForbiddenError());

    await expect(
      addDeliverable({ orgId: ORG_A, dealId: DEAL_ID, title: "Post" }),
    ).rejects.toThrow(ForbiddenError);
  });
});

// ─── transitionDealStatus — review gating ─────────────────────────────────────

describe("transitionDealStatus — review gating", () => {
  const reviewDealRow = {
    ...baseDealRow,
    status: "REVIEW",
  };

  it("blocks REVIEW → READY when canMarkDealReady returns denied", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockIsValidTransition.mockReturnValueOnce(true);
    mockDb.deal.findFirst.mockResolvedValueOnce(reviewDealRow);
    mockCanMarkDealReady.mockResolvedValueOnce({
      allowed: false,
      reasons: ["2 open risk issues must be resolved or dismissed before the deal can be marked Ready."],
    });

    await expect(
      transitionDealStatus(ORG_A, DEAL_ID, "READY"),
    ).rejects.toThrow(InvalidTransitionError);

    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "deal.ready.denied" }),
      }),
    );
  });

  it("allows REVIEW → READY when canMarkDealReady returns allowed", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockIsValidTransition.mockReturnValueOnce(true);
    mockDb.deal.findFirst.mockResolvedValueOnce(reviewDealRow);
    mockCanMarkDealReady.mockResolvedValueOnce({ allowed: true, reasons: [] });
    mockDb.dealRevision.findFirst.mockResolvedValueOnce(null);
    mockDb.dealRevision.create.mockResolvedValueOnce({
      id: "rev1", revisionNumber: 1, snapshotJson: {}, changedById: USER_ID,
      changeNote: null, createdAt: new Date(),
    });
    mockDb.deal.update.mockResolvedValueOnce({ ...reviewDealRow, status: "READY" });

    const result = await transitionDealStatus(ORG_A, DEAL_ID, "READY");
    expect(result.status).toBe("READY");
  });

  it("blocks READY → SUBMITTED when canSubmitDeal returns denied", async () => {
    const readyDealRow = { ...baseDealRow, status: "READY" };
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockIsValidTransition.mockReturnValueOnce(true);
    mockDb.deal.findFirst.mockResolvedValueOnce(readyDealRow);
    mockCanSubmitDeal.mockResolvedValueOnce({
      allowed: false,
      reasons: ["1 open HIGH or CRITICAL issue must be resolved or dismissed before submission."],
    });

    await expect(
      transitionDealStatus(ORG_A, DEAL_ID, "SUBMITTED"),
    ).rejects.toThrow(InvalidTransitionError);

    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "deal.submission.denied" }),
      }),
    );
  });

  it("emits deal.submission.denied audit event with denial reasons", async () => {
    const readyDealRow = { ...baseDealRow, status: "READY" };
    const denialReasons = ["Completeness check failed: MISSING_DOCUMENTS"];
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockIsValidTransition.mockReturnValueOnce(true);
    mockDb.deal.findFirst.mockResolvedValueOnce(readyDealRow);
    mockCanSubmitDeal.mockResolvedValueOnce({ allowed: false, reasons: denialReasons });

    await expect(
      transitionDealStatus(ORG_A, DEAL_ID, "SUBMITTED"),
    ).rejects.toThrow(InvalidTransitionError);

    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "deal.submission.denied",
          metadata: expect.objectContaining({ reasons: denialReasons }),
        }),
      }),
    );
  });

  it("does not call canMarkDealReady for non-READY transitions", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockIsValidTransition.mockReturnValueOnce(true);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDealRow);
    mockDb.dealRevision.findFirst.mockResolvedValueOnce(null);
    mockDb.dealRevision.create.mockResolvedValueOnce({
      id: "rev1", revisionNumber: 1, snapshotJson: {}, changedById: USER_ID,
      changeNote: null, createdAt: new Date(),
    });
    mockDb.deal.update.mockResolvedValueOnce({ ...baseDealRow, status: "REVIEW" });

    await transitionDealStatus(ORG_A, DEAL_ID, "REVIEW");

    expect(mockCanMarkDealReady).not.toHaveBeenCalled();
    expect(mockCanSubmitDeal).not.toHaveBeenCalled();
  });
});

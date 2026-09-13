/**
 * Unit tests: review service.
 *
 * Verifies:
 * - Permission enforcement (review:assign, review:resolve, deal:read)
 * - Org isolation — all queries carry organizationId
 * - Issue state machine — invalid transitions throw InvalidTransitionError
 * - Gating logic — canMarkDealReady and canSubmitDeal return structured reasons
 * - Audit events — every mutating function emits the correct action string
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
  InvalidTransitionError,
} from "@/lib/errors";

// ── DB mock ───────────────────────────────────────────────────────────────────

vi.mock("@/lib/database", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db: any = {
    riskIssue: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    deal: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    organizationMembership: {
      findUnique: vi.fn(),
    },
    packet: {
      count: vi.fn(),
    },
    auditEvent: { create: vi.fn() },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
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
}));

// ── Imports after mocks ───────────────────────────────────────────────────────

import { db } from "@/lib/database";
import { requireOrgAccess } from "@/lib/auth";
import {
  assignReviewerToDeal,
  createRiskIssue,
  resolveRiskIssue,
  dismissRiskIssue,
  updateRiskIssue,
  listRiskIssuesForDeal,
  canMarkDealReady,
  canSubmitDeal,
} from "@/modules/review/service";

// ── Test fixtures ─────────────────────────────────────────────────────────────

const ORG_ID = "11111111-1111-1111-1111-111111111111";
const DEAL_ID = "22222222-2222-2222-2222-222222222222";
const ISSUE_ID = "33333333-3333-3333-3333-333333333333";
const USER_ID = "44444444-4444-4444-4444-444444444444";
const REVIEWER_ID = "55555555-5555-5555-5555-555555555555";

const mockCtx = { user: { userId: USER_ID }, orgId: ORG_ID, role: "REVIEWER" };

const stubDealRow = {
  id: DEAL_ID,
  status: "REVIEW",
  assignedReviewerId: null,
  counterpartyName: "Nike",
  category: "ENDORSEMENT",
  compensationStructure: "FLAT_FEE",
  compensationValue: 10000,
  startDate: new Date("2025-01-01"),
  endDate: new Date("2025-12-31"),
  dueDate: null,
  _count: { parties: 1, deliverables: 2, documents: 1 },
};

const stubOpenIssue = {
  id: ISSUE_ID,
  dealId: DEAL_ID,
  organizationId: ORG_ID,
  type: "MISSING_SCOPE",
  severity: "HIGH",
  status: "OPEN",
  reviewerId: null,
  note: "Define scope in exhibit A",
  resolutionNote: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const stubResolvedIssue = { ...stubOpenIssue, status: "RESOLVED", resolutionNote: "Fixed" };

// ── beforeEach ────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireOrgAccess).mockResolvedValue(mockCtx as never);
  vi.mocked(db.auditEvent.create).mockResolvedValue({} as never);
});

// ─── assignReviewerToDeal ─────────────────────────────────────────────────────

describe("assignReviewerToDeal", () => {
  it("rejects when requireOrgAccess throws (missing review:assign)", async () => {
    vi.mocked(requireOrgAccess).mockRejectedValueOnce(
      new ForbiddenError("Insufficient permissions"),
    );
    await expect(
      assignReviewerToDeal({ orgId: ORG_ID, dealId: DEAL_ID, reviewerUserId: REVIEWER_ID }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws NotFoundError when deal does not exist in org", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(null);
    await expect(
      assignReviewerToDeal({ orgId: ORG_ID, dealId: DEAL_ID, reviewerUserId: REVIEWER_ID }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("throws ForbiddenError when reviewer is not an org member", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.organizationMembership.findUnique).mockResolvedValue(null);
    await expect(
      assignReviewerToDeal({ orgId: ORG_ID, dealId: DEAL_ID, reviewerUserId: REVIEWER_ID }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("assigns reviewer and emits review.assigned audit event", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.organizationMembership.findUnique).mockResolvedValue({
      id: "m1",
      role: "REVIEWER",
    } as never);
    vi.mocked(db.deal.update).mockResolvedValue({
      id: DEAL_ID,
      assignedReviewerId: REVIEWER_ID,
    } as never);

    await assignReviewerToDeal({
      orgId: ORG_ID,
      dealId: DEAL_ID,
      reviewerUserId: REVIEWER_ID,
    });

    expect(db.deal.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ assignedReviewerId: REVIEWER_ID }),
      }),
    );
    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "review.assigned" }),
      }),
    );
  });

  it("allows unassigning reviewer by passing null", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue({
      ...stubDealRow,
      assignedReviewerId: REVIEWER_ID,
    } as never);
    vi.mocked(db.deal.update).mockResolvedValue({
      id: DEAL_ID,
      assignedReviewerId: null,
    } as never);

    await assignReviewerToDeal({ orgId: ORG_ID, dealId: DEAL_ID, reviewerUserId: null });

    expect(db.deal.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ assignedReviewerId: null }),
      }),
    );
  });
});

// ─── createRiskIssue ──────────────────────────────────────────────────────────

describe("createRiskIssue", () => {
  it("requires review:resolve permission", async () => {
    vi.mocked(requireOrgAccess).mockRejectedValueOnce(
      new ForbiddenError("Insufficient permissions"),
    );
    await expect(
      createRiskIssue({
        orgId: ORG_ID,
        dealId: DEAL_ID,
        type: "EXCLUSIVITY",
        severity: "HIGH",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws ValidationError for empty type", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    await expect(
      createRiskIssue({ orgId: ORG_ID, dealId: DEAL_ID, type: "", severity: "MEDIUM" }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("persists issue and emits risk-issue.created", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.riskIssue.create).mockResolvedValue(stubOpenIssue as never);

    const result = await createRiskIssue({
      orgId: ORG_ID,
      dealId: DEAL_ID,
      type: "EXCLUSIVITY",
      severity: "HIGH",
      note: "Check exhibit B for scope",
    });

    expect(result.orgId).toBe(ORG_ID);
    expect(result.status).toBe("OPEN");
    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "risk-issue.created" }),
      }),
    );
  });

  it("scopes the query to the org — findFirst receives organizationId", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.riskIssue.create).mockResolvedValue(stubOpenIssue as never);

    await createRiskIssue({
      orgId: ORG_ID,
      dealId: DEAL_ID,
      type: "T",
      severity: "LOW",
    });

    expect(db.deal.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_ID }),
      }),
    );
    expect(db.riskIssue.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ organizationId: ORG_ID }),
      }),
    );
  });
});

// ─── resolveRiskIssue ─────────────────────────────────────────────────────────

describe("resolveRiskIssue", () => {
  it("throws NotFoundError when issue not in org", async () => {
    vi.mocked(db.riskIssue.findFirst).mockResolvedValue(null);
    await expect(
      resolveRiskIssue({ orgId: ORG_ID, issueId: ISSUE_ID, resolutionNote: "Fixed" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("throws ValidationError when resolutionNote is blank", async () => {
    vi.mocked(db.riskIssue.findFirst).mockResolvedValue(stubOpenIssue as never);
    await expect(
      resolveRiskIssue({ orgId: ORG_ID, issueId: ISSUE_ID, resolutionNote: "" }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("throws InvalidTransitionError when issue is already RESOLVED", async () => {
    vi.mocked(db.riskIssue.findFirst).mockResolvedValue(stubResolvedIssue as never);
    await expect(
      resolveRiskIssue({ orgId: ORG_ID, issueId: ISSUE_ID, resolutionNote: "Again" }),
    ).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it("transitions OPEN → RESOLVED and emits risk-issue.resolved", async () => {
    vi.mocked(db.riskIssue.findFirst).mockResolvedValue(stubOpenIssue as never);
    vi.mocked(db.riskIssue.update).mockResolvedValue({
      ...stubOpenIssue,
      status: "RESOLVED",
      resolutionNote: "Scope clarified in exhibit A",
    } as never);

    const result = await resolveRiskIssue({
      orgId: ORG_ID,
      issueId: ISSUE_ID,
      resolutionNote: "Scope clarified in exhibit A",
    });

    expect(result.status).toBe("RESOLVED");
    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "risk-issue.resolved" }),
      }),
    );
  });
});

// ─── dismissRiskIssue ─────────────────────────────────────────────────────────

describe("dismissRiskIssue", () => {
  it("transitions OPEN → DISMISSED and emits risk-issue.dismissed", async () => {
    vi.mocked(db.riskIssue.findFirst).mockResolvedValue(stubOpenIssue as never);
    vi.mocked(db.riskIssue.update).mockResolvedValue({
      ...stubOpenIssue,
      status: "DISMISSED",
    } as never);

    const result = await dismissRiskIssue({ orgId: ORG_ID, issueId: ISSUE_ID });

    expect(result.status).toBe("DISMISSED");
    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "risk-issue.dismissed" }),
      }),
    );
  });

  it("throws InvalidTransitionError when dismissing an already DISMISSED issue", async () => {
    vi.mocked(db.riskIssue.findFirst).mockResolvedValue({
      ...stubOpenIssue,
      status: "DISMISSED",
    } as never);
    await expect(
      dismissRiskIssue({ orgId: ORG_ID, issueId: ISSUE_ID }),
    ).rejects.toBeInstanceOf(InvalidTransitionError);
  });
});

// ─── updateRiskIssue ──────────────────────────────────────────────────────────

describe("updateRiskIssue", () => {
  it("rejects invalid status transition RESOLVED → DISMISSED", async () => {
    vi.mocked(db.riskIssue.findFirst).mockResolvedValue(stubResolvedIssue as never);
    await expect(
      updateRiskIssue({
        orgId: ORG_ID,
        issueId: ISSUE_ID,
        status: "DISMISSED",
      }),
    ).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it("allows OPEN → NEEDS_REVIEW and emits risk-issue.updated", async () => {
    vi.mocked(db.riskIssue.findFirst).mockResolvedValue(stubOpenIssue as never);
    vi.mocked(db.riskIssue.update).mockResolvedValue({
      ...stubOpenIssue,
      status: "NEEDS_REVIEW",
    } as never);

    const result = await updateRiskIssue({
      orgId: ORG_ID,
      issueId: ISSUE_ID,
      status: "NEEDS_REVIEW",
    });

    expect(result.status).toBe("NEEDS_REVIEW");
    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "risk-issue.updated" }),
      }),
    );
  });
});

// ─── listRiskIssuesForDeal ────────────────────────────────────────────────────

describe("listRiskIssuesForDeal", () => {
  it("requires deal:read permission", async () => {
    vi.mocked(requireOrgAccess).mockRejectedValueOnce(
      new ForbiddenError("Insufficient permissions"),
    );
    await expect(listRiskIssuesForDeal(ORG_ID, DEAL_ID)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it("returns org-scoped issues", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.riskIssue.findMany).mockResolvedValue([stubOpenIssue] as never);

    const result = await listRiskIssuesForDeal(ORG_ID, DEAL_ID);

    expect(result).toHaveLength(1);
    expect(result[0]?.orgId).toBe(ORG_ID);
  });
});

// ─── canMarkDealReady ─────────────────────────────────────────────────────────

describe("canMarkDealReady", () => {
  it("returns allowed:false with completeness reason when fields missing", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue({
      ...stubDealRow,
      counterpartyName: null,
      _count: { parties: 0, deliverables: 0, documents: 0 },
    } as never);
    vi.mocked(db.riskIssue.count).mockResolvedValue(0);

    const result = await canMarkDealReady(ORG_ID, DEAL_ID);

    expect(result.allowed).toBe(false);
    expect(result.reasons.some((r) => r.includes("Completeness"))).toBe(true);
  });

  it("returns allowed:false with open-issue reason when open issues exist", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.riskIssue.count).mockResolvedValue(2);

    const result = await canMarkDealReady(ORG_ID, DEAL_ID);

    expect(result.allowed).toBe(false);
    expect(result.reasons.some((r) => r.includes("open risk issue"))).toBe(true);
  });

  it("returns allowed:true when deal is complete and no open issues", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.riskIssue.count).mockResolvedValue(0);

    const result = await canMarkDealReady(ORG_ID, DEAL_ID);

    expect(result.allowed).toBe(true);
    expect(result.reasons).toHaveLength(0);
  });
});

// ─── canSubmitDeal ────────────────────────────────────────────────────────────

describe("canSubmitDeal", () => {
  it("returns allowed:false when HIGH/CRITICAL issues remain open", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.riskIssue.count).mockResolvedValue(1);
    vi.mocked(db.packet.count).mockResolvedValue(1);

    const result = await canSubmitDeal(ORG_ID, DEAL_ID);

    expect(result.allowed).toBe(false);
    expect(result.reasons.some((r) => r.includes("HIGH or CRITICAL"))).toBe(true);
  });

  it("returns allowed:false when no packet has been generated", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.riskIssue.count).mockResolvedValue(0);
    vi.mocked(db.packet.count).mockResolvedValue(0);

    const result = await canSubmitDeal(ORG_ID, DEAL_ID);

    expect(result.allowed).toBe(false);
    expect(result.reasons.some((r) => r.includes("packet"))).toBe(true);
  });

  it("returns allowed:true when deal is complete, no blocking issues, and packet exists", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValue(stubDealRow as never);
    vi.mocked(db.riskIssue.count).mockResolvedValue(0);
    vi.mocked(db.packet.count).mockResolvedValue(1);

    const result = await canSubmitDeal(ORG_ID, DEAL_ID);

    expect(result.allowed).toBe(true);
  });
});

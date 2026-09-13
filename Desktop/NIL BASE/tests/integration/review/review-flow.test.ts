/**
 * Integration-style tests: review workflow end-to-end flow.
 *
 * These tests exercise the full review module with mocked DB and auth layers.
 * They verify that:
 * - Reviewer can be assigned, issues can be created/resolved/dismissed.
 * - A deal blocked by open issues cannot advance to READY.
 * - A deal with resolved issues CAN advance to READY.
 * - HIGH/CRITICAL open issues block SUBMITTED.
 * - Audit events are emitted for each action in the flow.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { InvalidTransitionError } from "@/lib/errors";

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
    dealRevision: {
      create: vi.fn(),
      findFirst: vi.fn(),
    },
    deliverable: { create: vi.fn() },
    dealParty: { create: vi.fn() },
    packet: {
      count: vi.fn(),
    },
    auditEvent: { create: vi.fn() },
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
    isValidTransitionWithConfig: vi.fn((from: string, to: string) => TRANSITIONS[from]?.includes(to) ?? false),
    getAllowedNextStatuses: vi.fn(),
    VALID_TRANSITIONS: TRANSITIONS,
  };
});
vi.mock("@/modules/review", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/modules/review")>();
  return {
    ...original,
    canMarkDealReady: vi.fn(),
    canSubmitDeal: vi.fn(),
  };
});

// ── Imports after mocks ───────────────────────────────────────────────────────

import { db } from "@/lib/database";
import { requireOrgAccess } from "@/lib/auth";
import { createAuditEvent } from "@/modules/audit";
import { isValidTransition } from "@/modules/workflow";
import * as reviewModule from "@/modules/review";
import {
  assignReviewerToDeal,
  createRiskIssue,
  resolveRiskIssue,
  dismissRiskIssue,
  getDealReviewState,
  canMarkDealReady,
  canSubmitDeal,
} from "@/modules/review/service";
import { transitionDealStatus } from "@/modules/deals/service";

// ── Fixtures ──────────────────────────────────────────────────────────────────

const ORG = "11111111-1111-1111-1111-111111111111";
const DEAL = "22222222-2222-2222-2222-222222222222";
const REVIEWER = "33333333-3333-3333-3333-333333333333";
const ADVISOR = "44444444-4444-4444-4444-444444444444";
const ISSUE = "55555555-5555-5555-5555-555555555555";

const reviewerCtx = {
  user: { userId: REVIEWER },
  orgId: ORG,
  role: "REVIEWER",
};

const advisorCtx = {
  user: { userId: ADVISOR },
  orgId: ORG,
  role: "ADVISOR",
};

const completeDealRow = {
  id: DEAL,
  status: "REVIEW",
  assignedReviewerId: null,
  counterpartyName: "BrandCo",
  category: "ENDORSEMENT",
  compensationStructure: "FLAT_FEE",
  compensationValue: 5000,
  startDate: new Date("2025-01-01"),
  endDate: new Date("2025-12-31"),
  dueDate: null,
  _count: { parties: 1, deliverables: 1, documents: 1 },
};

const openHighIssue = {
  id: ISSUE,
  dealId: DEAL,
  organizationId: ORG,
  type: "EXCLUSIVITY_MISSING",
  severity: "HIGH",
  status: "OPEN",
  reviewerId: REVIEWER,
  note: "Exclusivity clause not defined",
  resolutionNote: null,
  createdAt: new Date("2025-06-01"),
  updatedAt: new Date("2025-06-01"),
};

const baseDealDetail = {
  id: DEAL,
  organizationId: ORG,
  athleteId: "a1",
  title: "BrandCo Deal",
  category: "ENDORSEMENT",
  status: "REVIEW",
  sourceTag: "MANUAL",
  counterpartyName: "BrandCo",
  counterpartyType: "Brand",
  compensationValue: 5000,
  compensationStructure: "FLAT_FEE",
  startDate: new Date("2025-01-01"),
  endDate: new Date("2025-12-31"),
  dueDate: null,
  assignedReviewerId: null,
  createdById: ADVISOR,
  createdAt: new Date("2025-01-01"),
  updatedAt: new Date("2025-01-01"),
  parties: [{ id: "p1", name: "BrandCo", role: "Counterparty", email: null, phone: null }],
  deliverables: [{ id: "d1", title: "Post", dueDate: null, completionState: "PENDING", createdAt: new Date(), updatedAt: new Date() }],
  documents: [{ id: "doc1", filename: "contract.pdf", mimeType: "application/pdf", sizeBytes: 1024, storageKey: "key", extractionStatus: "PENDING", uploadedById: ADVISOR, createdAt: new Date() }],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createAuditEvent).mockResolvedValue(undefined as never);
});

// ─── Full reviewer workflow: assign → create issue → resolve → ready ──────────

describe("Reviewer workflow flow", () => {
  it("full flow: assign reviewer, create issue, resolve it, then deal can be marked Ready", async () => {
    // Step 1: Assign reviewer
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(advisorCtx as never);
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(completeDealRow as never);
    vi.mocked(db.organizationMembership.findUnique).mockResolvedValueOnce({
      id: "m1",
      role: "REVIEWER",
    } as never);
    vi.mocked(db.deal.update).mockResolvedValueOnce({
      id: DEAL,
      assignedReviewerId: REVIEWER,
    } as never);

    await assignReviewerToDeal({ orgId: ORG, dealId: DEAL, reviewerUserId: REVIEWER });

    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "review.assigned" }),
      }),
    );

    // Step 2: Reviewer creates a HIGH risk issue
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(reviewerCtx as never);
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(completeDealRow as never);
    vi.mocked(db.riskIssue.create).mockResolvedValueOnce(openHighIssue as never);

    const issue = await createRiskIssue({
      orgId: ORG,
      dealId: DEAL,
      type: "EXCLUSIVITY_MISSING",
      severity: "HIGH",
      note: "Exclusivity clause not defined",
    });

    expect(issue.status).toBe("OPEN");
    expect(issue.severity).toBe("HIGH");
    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "risk-issue.created" }),
      }),
    );

    // Step 3: canMarkDealReady is blocked (open issue)
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(completeDealRow as never);
    vi.mocked(db.riskIssue.count).mockResolvedValueOnce(1);

    const blockedGate = await canMarkDealReady(ORG, DEAL);
    expect(blockedGate.allowed).toBe(false);
    expect(blockedGate.reasons[0]).toContain("open risk issue");

    // Step 4: Reviewer resolves the issue
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(reviewerCtx as never);
    vi.mocked(db.riskIssue.findFirst).mockResolvedValueOnce(openHighIssue as never);
    vi.mocked(db.riskIssue.update).mockResolvedValueOnce({
      ...openHighIssue,
      status: "RESOLVED",
      resolutionNote: "Exclusivity clause added in amended exhibit",
    } as never);

    const resolved = await resolveRiskIssue({
      orgId: ORG,
      issueId: ISSUE,
      resolutionNote: "Exclusivity clause added in amended exhibit",
    });

    expect(resolved.status).toBe("RESOLVED");
    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "risk-issue.resolved" }),
      }),
    );

    // Step 5: Now canMarkDealReady should be allowed
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(completeDealRow as never);
    vi.mocked(db.riskIssue.count).mockResolvedValueOnce(0);

    const allowedGate = await canMarkDealReady(ORG, DEAL);
    expect(allowedGate.allowed).toBe(true);
    expect(allowedGate.reasons).toHaveLength(0);
  });

  it("deal blocked from READY → SUBMITTED when HIGH issue remains; clears after dismiss", async () => {
    // Deal with 1 open HIGH issue blocks submission
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(completeDealRow as never);
    vi.mocked(db.riskIssue.count).mockResolvedValueOnce(1);
    vi.mocked(db.packet.count).mockResolvedValueOnce(1);

    const submitBlocked = await canSubmitDeal(ORG, DEAL);
    expect(submitBlocked.allowed).toBe(false);
    expect(submitBlocked.reasons[0]).toContain("HIGH or CRITICAL");

    // Reviewer dismisses the issue
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(reviewerCtx as never);
    vi.mocked(db.riskIssue.findFirst).mockResolvedValueOnce(openHighIssue as never);
    vi.mocked(db.riskIssue.update).mockResolvedValueOnce({
      ...openHighIssue,
      status: "DISMISSED",
      resolutionNote: "Risk accepted by counsel",
    } as never);

    await dismissRiskIssue({
      orgId: ORG,
      issueId: ISSUE,
      resolutionNote: "Risk accepted by counsel",
    });

    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "risk-issue.dismissed" }),
      }),
    );

    // Now submission is unblocked (issue gone, packet exists)
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(completeDealRow as never);
    vi.mocked(db.riskIssue.count).mockResolvedValueOnce(0);
    vi.mocked(db.packet.count).mockResolvedValueOnce(1);

    const submitAllowed = await canSubmitDeal(ORG, DEAL);
    expect(submitAllowed.allowed).toBe(true);
  });

  it("getDealReviewState returns correct counts and assigned reviewer", async () => {
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(reviewerCtx as never);
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce({
      ...completeDealRow,
      assignedReviewerId: REVIEWER,
    } as never);
    vi.mocked(db.riskIssue.findMany).mockResolvedValueOnce([
      openHighIssue,
      { ...openHighIssue, id: "i2", status: "RESOLVED", severity: "MEDIUM" },
      { ...openHighIssue, id: "i3", status: "DISMISSED", severity: "LOW" },
    ] as never);

    const state = await getDealReviewState(ORG, DEAL);

    expect(state.assignedReviewerId).toBe(REVIEWER);
    expect(state.openCount).toBe(1);
    expect(state.resolvedCount).toBe(1);
    expect(state.dismissedCount).toBe(1);
    expect(state.issues).toHaveLength(3);
    expect(state.completeness.isComplete).toBe(true);
  });

  it("transitionDealStatus emits deal.ready.denied when gating blocks READY", async () => {
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(advisorCtx as never);
    vi.mocked(isValidTransition).mockReturnValueOnce(true);
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(baseDealDetail as never);
    vi.mocked(reviewModule.canMarkDealReady).mockResolvedValueOnce({
      allowed: false,
      reasons: ["1 open risk issue must be resolved or dismissed before the deal can be marked Ready."],
    });

    await expect(
      transitionDealStatus(ORG, DEAL, "READY"),
    ).rejects.toBeInstanceOf(InvalidTransitionError);

    expect(db.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "deal.ready.denied" }),
      }),
    );
  });
});

// ─── Org isolation ────────────────────────────────────────────────────────────

describe("Org isolation", () => {
  it("canMarkDealReady returns allowed:false for unknown deal (cross-org attack)", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(null);

    const result = await canMarkDealReady("other-org-id", DEAL);
    expect(result.allowed).toBe(false);
    expect(result.reasons[0]).toContain("not found");
  });

  it("createRiskIssue query uses organizationId from caller, not from body", async () => {
    // Use a valid UUID that simulates a deal belonging to a different org.
    const dealInOtherOrg = "99999999-9999-9999-9999-999999999999";
    vi.mocked(requireOrgAccess).mockResolvedValueOnce(reviewerCtx as never);
    // The query scope enforces ORG_ID, so the deal is not found (cross-org deal).
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(null);

    await expect(
      createRiskIssue({
        orgId: ORG,
        dealId: dealInOtherOrg,
        type: "TEST",
        severity: "LOW",
      }),
    ).rejects.toThrow();

    expect(db.deal.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG }),
      }),
    );
  });
});

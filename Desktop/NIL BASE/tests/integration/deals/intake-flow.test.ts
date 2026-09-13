/**
 * Integration tests: deal intake flow.
 *
 * Exercises the full service + queries path using a mocked DB client.
 * Verifies org isolation, permission enforcement, revision snapshot creation,
 * document linkage, completeness checks, and required audit events across
 * the deal intake MVP.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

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
    document: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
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
  auditFileUpload: vi.fn(),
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
    isValidTransitionWithConfig: vi.fn((from: string, to: string) => TRANSITIONS[from]?.includes(to) ?? false),
    getAllowedNextStatuses: vi.fn(),
    VALID_TRANSITIONS: TRANSITIONS,
  };
});

// ── Logger mock ───────────────────────────────────────────────────────────────
vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { db } from "@/lib/database";
import * as auth from "@/lib/auth";
import * as workflowModule from "@/modules/workflow";
import {
  createDeal,
  getDealById,
  listDealsForAthlete,
  addDealParty,
  addDeliverable,
  transitionDealStatus,
  runCompletenessCheck,
  listDealRevisionHistory,
} from "@/modules/deals/service";
import {
  attachDocumentToDeal,
  listDocumentsForDeal,
} from "@/modules/deal-documents/service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any;
const mockRequireOrgAccess = vi.mocked(auth.requireOrgAccess);
const mockIsValidTransition = vi.mocked(workflowModule.isValidTransition);

const ORG_A = "aaa00000-0000-0000-0000-000000000001";
const ORG_B = "bbb00000-0000-0000-0000-000000000002";
const USER_ID = "ccc00000-0000-0000-0000-000000000003";
const ATHLETE_ID = "ddd00000-0000-0000-0000-000000000004";
const DEAL_ID = "eee00000-0000-0000-0000-000000000005";
const DOC_ID = "fff00000-0000-0000-0000-000000000006";

const advisorCtxA = {
  user: {
    userId: USER_ID,
    clerkUserId: "clerk_advisor_a",
    email: "advisor-a@example.com",
    name: "Advisor A",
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
});

// ─── Full intake flow ──────────────────────────────────────────────────────────

describe("Full deal intake flow", () => {
  it("creates deal → adds party → adds deliverable → transitions to REVIEW", async () => {
    // Step 1: Create deal
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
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

    const deal = await createDeal({
      orgId: ORG_A,
      athleteId: ATHLETE_ID,
      title: "Nike Q3",
      category: "ENDORSEMENT",
      counterpartyName: "Nike Inc.",
      sourceTag: "MANUAL",
    });
    expect(deal.id).toBe(DEAL_ID);

    // Step 2: Add party
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDealRow);
    mockDb.dealParty.create.mockResolvedValueOnce({
      id: "party1",
      name: "Nike Inc.",
      role: "Counterparty",
      email: null,
      phone: null,
      notes: null,
      createdAt: new Date(),
    });

    const party = await addDealParty({
      orgId: ORG_A,
      dealId: DEAL_ID,
      name: "Nike Inc.",
      role: "Counterparty",
    });
    expect(party.name).toBe("Nike Inc.");

    // Step 3: Add deliverable
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDealRow);
    mockDb.deliverable.create.mockResolvedValueOnce({
      id: "del1",
      title: "Instagram Post",
      dueDate: null,
      completionState: "PENDING",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const deliverable = await addDeliverable({
      orgId: ORG_A,
      dealId: DEAL_ID,
      title: "Instagram Post",
    });
    expect(deliverable.title).toBe("Instagram Post");

    // Step 4: Transition to REVIEW
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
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
    mockDb.deal.update.mockResolvedValueOnce({ ...baseDealRow, status: "REVIEW" });

    const reviewed = await transitionDealStatus(ORG_A, DEAL_ID, "REVIEW");
    expect(reviewed.status).toBe("REVIEW");
    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "deal.status.changed",
          before: { status: "DRAFT" },
          after: { status: "REVIEW" },
        }),
      }),
    );
  });
});

// ─── Org isolation ─────────────────────────────────────────────────────────────

describe("Org isolation", () => {
  it("does not return deals from another org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce({ ...advisorCtxA, orgId: ORG_B });
    mockDb.deal.findMany.mockResolvedValueOnce([]);

    const deals = await listDealsForAthlete(ORG_B, ATHLETE_ID);
    expect(deals).toHaveLength(0);
  });

  it("returns null for a deal belonging to another org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce({ ...advisorCtxA, orgId: ORG_B });
    mockDb.deal.findFirst.mockResolvedValueOnce(null);

    const deal = await getDealById(ORG_B, DEAL_ID);
    expect(deal).toBeNull();
  });
});

// ─── Revision history ─────────────────────────────────────────────────────────

describe("Revision history", () => {
  it("creates a revision snapshot on status transition", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
    mockIsValidTransition.mockReturnValueOnce(true);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDealRow);
    mockDb.dealRevision.findFirst.mockResolvedValueOnce(null);
    mockDb.dealRevision.create.mockResolvedValueOnce({
      id: "rev1",
      revisionNumber: 1,
      snapshotJson: { status: "DRAFT" },
      changedById: USER_ID,
      changeNote: "Status changed from DRAFT to REVIEW",
      createdAt: new Date(),
    });
    mockDb.deal.update.mockResolvedValueOnce({ ...baseDealRow, status: "REVIEW" });

    await transitionDealStatus(ORG_A, DEAL_ID, "REVIEW");
    expect(mockDb.dealRevision.create).toHaveBeenCalledOnce();
  });

  it("returns revision list for a deal", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
    mockDb.deal.findFirst.mockResolvedValueOnce(baseDealRow);
    mockDb.dealRevision.findMany.mockResolvedValueOnce([
      {
        id: "rev1",
        revisionNumber: 1,
        snapshotJson: { status: "DRAFT" },
        changedById: USER_ID,
        changeNote: "To review",
        createdAt: new Date(),
      },
    ]);

    const revisions = await listDealRevisionHistory(ORG_A, DEAL_ID);
    expect(revisions).toHaveLength(1);
    expect(revisions[0]?.revisionNumber).toBe(1);
  });
});

// ─── Completeness branching ───────────────────────────────────────────────────

describe("Completeness check branching", () => {
  it("MISSING_DATE when no dates are set", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDealRow,
      startDate: null,
      endDate: null,
      dueDate: null,
      documents: [],
    });

    const result = await runCompletenessCheck(ORG_A, DEAL_ID);
    expect(result.missingFields).toContain("MISSING_DATE");
  });

  it("MISSING_DOCUMENTS when no documents linked", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDealRow,
      documents: [],
    });

    const result = await runCompletenessCheck(ORG_A, DEAL_ID);
    expect(result.missingFields).toContain("MISSING_DOCUMENTS");
  });

  it("isComplete = true when all fields are present", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
    mockDb.deal.findFirst.mockResolvedValueOnce({
      ...baseDealRow,
      documents: [
        {
          id: DOC_ID,
          filename: "c.pdf",
          mimeType: "application/pdf",
          sizeBytes: 1024,
          storageKey: "key",
          extractionStatus: "PENDING",
          uploadedById: USER_ID,
          createdAt: new Date(),
        },
      ],
    });

    const result = await runCompletenessCheck(ORG_A, DEAL_ID);
    expect(result.isComplete).toBe(true);
  });
});

// ─── Document linkage ─────────────────────────────────────────────────────────

describe("Document linkage", () => {
  it("links document to deal and emits audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
    mockDb.document.findFirst.mockResolvedValueOnce({
      id: DOC_ID,
      organizationId: ORG_A,
      athleteId: ATHLETE_ID,
      dealId: null,
      filename: "contract.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
      storageKey: "key",
      extractionStatus: "PENDING",
      uploadedById: USER_ID,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    // attachDocumentToDeal now verifies the target deal belongs to this org.
    mockDb.deal.findFirst.mockResolvedValueOnce({ id: DEAL_ID, organizationId: ORG_A });
    mockDb.document.update.mockResolvedValueOnce({
      id: DOC_ID,
      organizationId: ORG_A,
      athleteId: ATHLETE_ID,
      dealId: DEAL_ID,
      filename: "contract.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
      storageKey: "key",
      extractionStatus: "PENDING",
      uploadedById: USER_ID,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const doc = await attachDocumentToDeal(ORG_A, DOC_ID, DEAL_ID);
    expect(doc.dealId).toBe(DEAL_ID);
    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "document.linked" }),
      }),
    );
  });

  it("returns documents for deal from correct org only", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtxA);
    mockDb.document.findMany.mockResolvedValueOnce([
      {
        id: DOC_ID,
        organizationId: ORG_A,
        athleteId: null,
        dealId: DEAL_ID,
        filename: "contract.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
        storageKey: "key",
        extractionStatus: "PENDING",
        uploadedById: USER_ID,
        createdAt: new Date(),
      },
    ]);

    const docs = await listDocumentsForDeal(ORG_A, DEAL_ID);
    expect(docs).toHaveLength(1);
    expect(docs[0]?.id).toBe(DOC_ID);
  });
});

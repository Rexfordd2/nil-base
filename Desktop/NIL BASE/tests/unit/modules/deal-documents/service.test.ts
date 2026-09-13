/**
 * Unit tests: deal-documents service.
 *
 * Verifies org isolation on document queries, permission enforcement,
 * document linkage to deals, and audit event emissions.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError, NotFoundError } from "@/lib/errors";

// ── DB mock ──────────────────────────────────────────────────────────────────
vi.mock("@/lib/database", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db: any = {
    document: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    deal: {
      findFirst: vi.fn(),
    },
    auditEvent: { create: vi.fn() },
    outboxEvent: {
      findUnique: vi.fn(),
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
vi.mock("@/lib/auth", () => ({
  requireOrgAccess: vi.fn(),
}));

// ── Audit mock ────────────────────────────────────────────────────────────────
vi.mock("@/modules/audit", () => ({
  createAuditEvent: vi.fn(),
  auditFileUpload: vi.fn(),
}));

// ── Storage mock ──────────────────────────────────────────────────────────────
vi.mock("@/lib/storage", () => ({
  generateUploadUrl: vi.fn(),
  generateDownloadUrl: vi.fn(),
  buildStorageKey: vi.fn().mockReturnValue("orgs/aaa/deals/eee/uuid.pdf"),
}));

vi.mock("@/lib/jobs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/jobs")>();
  return { ...actual, scheduleOutboxDispatch: vi.fn() };
});

// ── Logger mock ───────────────────────────────────────────────────────────────
vi.mock("@/lib/observability", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { db } from "@/lib/database";
import * as auth from "@/lib/auth";
import * as storage from "@/lib/storage";
import {
  attachDocumentToDeal,
  listDocumentsForDeal,
  getDownloadUrl,
} from "@/modules/deal-documents/service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb = db as any;
const mockDealFindFirst: ReturnType<typeof vi.fn> = mockDb.deal.findFirst;
const mockRequireOrgAccess = vi.mocked(auth.requireOrgAccess);
const mockGenerateDownloadUrl = vi.mocked(storage.generateDownloadUrl);

const ORG_A = "aaa00000-0000-0000-0000-000000000001";
const ORG_B = "bbb00000-0000-0000-0000-000000000002";
const USER_ID = "ccc00000-0000-0000-0000-000000000003";
const DEAL_ID = "eee00000-0000-0000-0000-000000000005";
const DOC_ID = "fff00000-0000-0000-0000-000000000006";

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

const baseDocRow = {
  id: DOC_ID,
  organizationId: ORG_A,
  athleteId: null,
  dealId: DEAL_ID,
  filename: "contract.pdf",
  mimeType: "application/pdf",
  sizeBytes: 51200,
  storageKey: "orgs/aaa/deals/eee/uuid.pdf",
  extractionStatus: "PENDING",
  uploadedById: USER_ID,
  createdAt: new Date(),
  updatedAt: new Date(),
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── attachDocumentToDeal ─────────────────────────────────────────────────────

describe("attachDocumentToDeal", () => {
  it("links an existing document to a deal and emits audit event", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.document.findFirst.mockResolvedValueOnce(baseDocRow);
    // Deal existence check passes
    mockDealFindFirst.mockResolvedValueOnce({ id: DEAL_ID, organizationId: ORG_A });
    mockDb.document.update.mockResolvedValueOnce({ ...baseDocRow, dealId: DEAL_ID });

    const result = await attachDocumentToDeal(ORG_A, DOC_ID, DEAL_ID);

    expect(result.dealId).toBe(DEAL_ID);
    expect(mockDb.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "document.linked" }),
      }),
    );
  });

  it("throws NotFoundError when document does not exist in org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.document.findFirst.mockResolvedValueOnce(null);

    await expect(attachDocumentToDeal(ORG_A, DOC_ID, DEAL_ID)).rejects.toThrow(
      NotFoundError,
    );
  });

  it("throws NotFoundError when target deal does not belong to the org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    // Document lookup succeeds for ORG_A
    mockDb.document.findFirst.mockResolvedValueOnce(baseDocRow);
    // Deal lookup returns null — the deal belongs to a different org
    mockDealFindFirst.mockResolvedValueOnce(null);

    await expect(attachDocumentToDeal(ORG_A, DOC_ID, DEAL_ID)).rejects.toThrow(
      NotFoundError,
    );
    // The document update must NOT be called when the deal check fails
    expect(mockDb.document.update).not.toHaveBeenCalled();
  });

  it("enforces deal:update permission", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(new ForbiddenError());

    await expect(attachDocumentToDeal(ORG_A, DOC_ID, DEAL_ID)).rejects.toThrow(
      ForbiddenError,
    );
  });
});

// ─── listDocumentsForDeal ─────────────────────────────────────────────────────

describe("listDocumentsForDeal", () => {
  it("returns documents scoped to org and deal", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.document.findMany.mockResolvedValueOnce([baseDocRow]);

    const docs = await listDocumentsForDeal(ORG_A, DEAL_ID);
    expect(docs).toHaveLength(1);
    expect(docs[0]?.id).toBe(DOC_ID);
  });

  it("returns empty list for org with no documents", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce({ ...advisorCtx, orgId: ORG_B });
    mockDb.document.findMany.mockResolvedValueOnce([]);

    const docs = await listDocumentsForDeal(ORG_B, DEAL_ID);
    expect(docs).toHaveLength(0);
  });

  it("enforces deal:read permission", async () => {
    mockRequireOrgAccess.mockRejectedValueOnce(new ForbiddenError());
    await expect(listDocumentsForDeal(ORG_A, DEAL_ID)).rejects.toThrow(ForbiddenError);
  });
});

// ─── getDownloadUrl ───────────────────────────────────────────────────────────

describe("getDownloadUrl", () => {
  it("returns a signed download URL", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.document.findFirst.mockResolvedValueOnce(baseDocRow);
    mockGenerateDownloadUrl.mockResolvedValueOnce("https://s3.example.com/signed");

    const url = await getDownloadUrl(DOC_ID, ORG_A);
    expect(url).toBe("https://s3.example.com/signed");
  });

  it("throws NotFoundError when document not in org", async () => {
    mockRequireOrgAccess.mockResolvedValueOnce(advisorCtx);
    mockDb.document.findFirst.mockResolvedValueOnce(null);

    await expect(getDownloadUrl(DOC_ID, ORG_A)).rejects.toThrow(NotFoundError);
  });
});

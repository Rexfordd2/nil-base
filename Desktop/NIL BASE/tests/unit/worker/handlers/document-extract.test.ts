/**
 * Unit tests for the document-extract worker handler.
 *
 * Covers payload validation, document-not-found, dealId mismatch guard,
 * and successful extraction orchestration — using vi.mock so no live DB
 * or S3 is needed.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Hoisted mocks ─────────────────────────────────────────────────────────────

const {
  mockDbDocumentFindFirst,
  mockWriteStrictAudit,
  mockAppendTransactionalAudit,
  mockUpdateDocumentExtractionStatus,
  mockGenerateDownloadUrl,
  mockBuildAiContextForDeal,
  mockExtractDocumentTerms,
  mockExtractDocumentClauses,
  mockPersistDocumentExtractionResults,
  mockClaimWorkerJob,
  mockCompleteWorkerJob,
  mockFailWorkerJob,
} = vi.hoisted(() => ({
  mockDbDocumentFindFirst: vi.fn(),
  mockWriteStrictAudit: vi.fn(),
  mockAppendTransactionalAudit: vi.fn(),
  mockUpdateDocumentExtractionStatus: vi.fn(),
  mockGenerateDownloadUrl: vi.fn(),
  mockBuildAiContextForDeal: vi.fn(),
  mockExtractDocumentTerms: vi.fn(),
  mockExtractDocumentClauses: vi.fn(),
  mockPersistDocumentExtractionResults: vi.fn(),
  mockClaimWorkerJob: vi.fn(),
  mockCompleteWorkerJob: vi.fn(),
  mockFailWorkerJob: vi.fn(),
}));

vi.mock("@/lib/database", () => ({
  db: {
    document: { findFirst: mockDbDocumentFindFirst },
    $transaction: async (fn: (tx: { auditEvent: { count: () => Promise<number> } }) => unknown) =>
      fn({ auditEvent: { count: async () => 0 } }),
  },
  withOrgScope: (orgId: string) => ({ organizationId: orgId }),
}));

vi.mock("@/modules/audit/transactional", () => ({
  writeStrictAudit: mockWriteStrictAudit,
  appendTransactionalAudit: mockAppendTransactionalAudit,
  SYSTEM_ACTORS: { DOCUMENT_EXTRACT_WORKER: "DOCUMENT_EXTRACT_WORKER" },
}));

vi.mock("@/lib/jobs/worker-claim", () => ({
  claimWorkerJob: mockClaimWorkerJob,
  completeWorkerJob: mockCompleteWorkerJob,
  failWorkerJob: mockFailWorkerJob,
  WORKER_CLAIM_JOBS: { DOCUMENT_EXTRACT: "document.extract", PACKET_AI_SUMMARY: "packet.ai-summary" },
}));

vi.mock("@/modules/ai-assist/queries", () => ({
  updateDocumentExtractionStatus: mockUpdateDocumentExtractionStatus,
}));

vi.mock("@/lib/storage", () => ({
  generateDownloadUrl: mockGenerateDownloadUrl,
}));

vi.mock("@/modules/ai-assist/service", () => ({
  buildAiContextForDeal: mockBuildAiContextForDeal,
  extractDocumentTerms: mockExtractDocumentTerms,
  extractDocumentClauses: mockExtractDocumentClauses,
  persistDocumentExtractionResults: mockPersistDocumentExtractionResults,
}));

import { handleDocumentExtract } from "@/worker/handlers/document-extract";

const DOC_ID  = "00000000-0000-0000-0000-000000000001";
const DEAL_ID = "00000000-0000-0000-0000-000000000002";
const ORG_ID  = "00000000-0000-0000-0000-000000000003";
const OTHER_DEAL = "00000000-0000-0000-0000-000000000099";

function makeJob(overrides?: Record<string, string>) {
  return {
    data: {
      documentId: DOC_ID,
      dealId: DEAL_ID,
      orgId: ORG_ID,
      ...overrides,
    },
  };
}

function makeDoc(overrides?: Partial<{ dealId: string | null; mimeType: string; extractionStatus: string }>) {
  return {
    id: DOC_ID,
    storageKey: `orgs/${ORG_ID}/deals/${DEAL_ID}/contract.txt`,
    mimeType: "text/plain",
    filename: "contract.txt",
    dealId: DEAL_ID,
    extractionStatus: "PROCESSING",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockWriteStrictAudit.mockResolvedValue(undefined);
  mockAppendTransactionalAudit.mockResolvedValue(undefined);
  mockUpdateDocumentExtractionStatus.mockResolvedValue(undefined);
  mockPersistDocumentExtractionResults.mockResolvedValue(undefined);
  mockClaimWorkerJob.mockResolvedValue({ outcome: "claimed", claimId: "claim-1" });
  mockCompleteWorkerJob.mockResolvedValue(undefined);
  mockFailWorkerJob.mockResolvedValue(undefined);
});

// ─── Payload validation ───────────────────────────────────────────────────────

describe("handleDocumentExtract — payload validation", () => {
  it("returns early without throwing on a malformed payload (no UUID)", async () => {
    const job = { data: { documentId: "not-a-uuid", dealId: DEAL_ID, orgId: ORG_ID } };
    await expect(handleDocumentExtract(job)).resolves.toBeUndefined();
    expect(mockDbDocumentFindFirst).not.toHaveBeenCalled();
  });

  it("returns early on empty payload", async () => {
    const job = { data: {} };
    await expect(handleDocumentExtract(job)).resolves.toBeUndefined();
    expect(mockDbDocumentFindFirst).not.toHaveBeenCalled();
  });
});

// ─── Document not found ───────────────────────────────────────────────────────

describe("handleDocumentExtract — document not found", () => {
  it("emits ai.extraction.failed audit and returns without throwing", async () => {
    mockDbDocumentFindFirst.mockResolvedValueOnce(null);

    await handleDocumentExtract(makeJob());

    const failedAudit = mockWriteStrictAudit.mock.calls.find(
      (c) => c[0].action === "ai.extraction.failed",
    );
    expect(failedAudit).toBeDefined();
    expect(failedAudit?.[0].metadata?.reason).toMatch(/not found/i);
  });
});

// ─── dealId mismatch ─────────────────────────────────────────────────────────

describe("handleDocumentExtract — dealId mismatch", () => {
  it("emits ai.extraction.failed and aborts when doc.dealId !== payload.dealId", async () => {
    // Document is linked to a different deal than the job payload claims.
    mockDbDocumentFindFirst.mockResolvedValueOnce(makeDoc({ dealId: OTHER_DEAL }));

    await handleDocumentExtract(makeJob({ dealId: DEAL_ID }));

    const failedAudit = mockWriteStrictAudit.mock.calls.find(
      (c) => c[0].action === "ai.extraction.failed",
    );
    expect(failedAudit).toBeDefined();
    expect(failedAudit?.[0].metadata?.reason).toMatch(/mismatch/i);
    expect(failedAudit?.[0].metadata?.payloadDealId).toBe(DEAL_ID);
    expect(failedAudit?.[0].metadata?.documentDealId).toBe(OTHER_DEAL);

    // AI extraction must not proceed for the wrong deal.
    expect(mockBuildAiContextForDeal).not.toHaveBeenCalled();
    expect(mockExtractDocumentTerms).not.toHaveBeenCalled();
    expect(mockExtractDocumentClauses).not.toHaveBeenCalled();
  });

  it("proceeds normally when doc.dealId matches the job payload dealId", async () => {
    mockDbDocumentFindFirst.mockResolvedValueOnce(makeDoc({ dealId: DEAL_ID }));

    const aiContext = { dealId: DEAL_ID, orgId: ORG_ID, athleteName: "Jane" };
    mockGenerateDownloadUrl.mockResolvedValueOnce("https://s3.example.com/contract.txt");

    // Simulate a minimal fetch response containing document text.
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      headers: { get: () => "100" },
      arrayBuffer: async () => new TextEncoder().encode("Contract text").buffer,
    } as unknown as Response);

    mockBuildAiContextForDeal.mockResolvedValueOnce(aiContext);
    const termsResult = {
      success: true, keyTerms: [], failureReason: undefined, modelId: "gpt-4", latencyMs: 100,
    };
    const clausesResult = {
      success: true, clauses: [], redFlags: [], failureReason: undefined, modelId: "gpt-4", latencyMs: 100,
    };
    mockExtractDocumentTerms.mockResolvedValueOnce(termsResult);
    mockExtractDocumentClauses.mockResolvedValueOnce(clausesResult);

    await handleDocumentExtract(makeJob());

    expect(mockBuildAiContextForDeal).toHaveBeenCalledWith(ORG_ID, DEAL_ID);
    expect(mockPersistDocumentExtractionResults).toHaveBeenCalled();
  });

  it("skips duplicate delivery when extraction is already DONE", async () => {
    mockDbDocumentFindFirst.mockResolvedValueOnce(makeDoc({ extractionStatus: "DONE" }));
    mockClaimWorkerJob.mockResolvedValueOnce({ outcome: "already_done" });

    await handleDocumentExtract(makeJob());

    expect(mockWriteStrictAudit).not.toHaveBeenCalled();
    expect(mockBuildAiContextForDeal).not.toHaveBeenCalled();
    expect(mockPersistDocumentExtractionResults).not.toHaveBeenCalled();
  });
});

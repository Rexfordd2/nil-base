/**
 * Unit tests: ai-assist service.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";

// ── DB mock ────────────────────────────────────────────────────────────────────

const mockAiSuggestion = {
  id: "11111111-1111-1111-1111-111111111111",
  organizationId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  runId: "22222222-2222-2222-2222-222222222222",
  dealId: "33333333-3333-3333-3333-333333333333",
  documentId: null,
  packetId: null,
  kind: "KEY_TERM",
  label: "Payment Term",
  content: "Net 30",
  sourceSnippet: "payment shall be made within 30 days",
  editedContent: null,
  status: "PENDING_REVIEW",
  reviewerNote: null,
  decidedByUserId: null,
  decidedAt: null,
  createdAt: new Date("2026-01-01"),
};

vi.mock("@/lib/database", () => ({
  db: {
    aiSuggestion: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    aiRun: {
      create: vi.fn(),
      update: vi.fn(),
    },
    deal: {
      findFirst: vi.fn(),
    },
    packet: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
    document: {
      updateMany: vi.fn(),
    },
    $transaction: vi.fn((ops: unknown[]) => Promise.all(ops)),
  },
  withOrgScope: (orgId: string) => ({ organizationId: orgId }),
}));

vi.mock("@/lib/auth", () => ({
  requireOrgAccess: vi.fn(),
}));

vi.mock("@/modules/audit", () => ({
  createAuditEvent: vi.fn(),
}));

vi.mock("@/lib/ai/llm-client", () => ({
  callChatCompletion: vi.fn(),
}));

import { db } from "@/lib/database";
import { requireOrgAccess } from "@/lib/auth";
import { createAuditEvent } from "@/modules/audit";
import { callChatCompletion } from "@/lib/ai/llm-client";
import {
  listAiSuggestionsForDeal,
  acceptAiSuggestion,
  rejectAiSuggestion,
  getAiSourceSnippets,
  extractDocumentTerms,
  extractDocumentClauses,
  buildAiContextForDeal,
  draftPacketSummary,
  suggestIncompleteSubmissionQuestions,
} from "@/modules/ai-assist/service";

const ORG_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const DEAL_ID = "33333333-3333-3333-3333-333333333333";
const DOC_ID = "44444444-4444-4444-4444-444444444444";
const PACKET_ID = "55555555-5555-5555-5555-555555555555";
const SUG_ID = "11111111-1111-1111-1111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireOrgAccess).mockResolvedValue({
    orgId: ORG_ID,
    user: { userId: USER_ID },
    role: "admin",
  } as never);
  vi.mocked(createAuditEvent).mockResolvedValue(undefined as never);
});

// ─── listAiSuggestionsForDeal ──────────────────────────────────────────────────

describe("listAiSuggestionsForDeal", () => {
  it("enforces deal:read permission", async () => {
    vi.mocked(requireOrgAccess).mockRejectedValueOnce(new ForbiddenError("deal:read"));
    await expect(listAiSuggestionsForDeal(ORG_ID, DEAL_ID)).rejects.toThrow(ForbiddenError);
    expect(vi.mocked(requireOrgAccess)).toHaveBeenCalledWith(ORG_ID, "deal:read");
  });

  it("returns empty array when no suggestions exist", async () => {
    vi.mocked(db.aiSuggestion.findMany).mockResolvedValueOnce([]);
    const result = await listAiSuggestionsForDeal(ORG_ID, DEAL_ID);
    expect(result).toEqual([]);
  });

  it("maps rows with org isolation", async () => {
    vi.mocked(db.aiSuggestion.findMany).mockResolvedValueOnce([mockAiSuggestion] as never);
    const result = await listAiSuggestionsForDeal(ORG_ID, DEAL_ID);
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe(SUG_ID);
    expect(result[0]!.orgId).toBe(ORG_ID);
    expect(vi.mocked(db.aiSuggestion.findMany)).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ dealId: DEAL_ID }),
      }),
    );
  });
});

// ─── acceptAiSuggestion ───────────────────────────────────────────────────────

describe("acceptAiSuggestion", () => {
  it("enforces review:resolve permission", async () => {
    vi.mocked(requireOrgAccess).mockRejectedValueOnce(new ForbiddenError("review:resolve"));
    await expect(
      acceptAiSuggestion({ orgId: ORG_ID, suggestionId: SUG_ID }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("throws NotFoundError when suggestion does not exist", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(null);
    await expect(
      acceptAiSuggestion({ orgId: ORG_ID, suggestionId: SUG_ID }),
    ).rejects.toThrow(NotFoundError);
  });

  it("throws ValidationError when suggestion is already decided", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce({
      ...mockAiSuggestion,
      status: "ACCEPTED",
    } as never);
    await expect(
      acceptAiSuggestion({ orgId: ORG_ID, suggestionId: SUG_ID }),
    ).rejects.toThrow(ValidationError);
  });

  it("marks suggestion as ACCEPTED when no edit is provided", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(mockAiSuggestion as never);
    vi.mocked(db.aiSuggestion.update).mockResolvedValueOnce({
      ...mockAiSuggestion,
      status: "ACCEPTED",
      decidedByUserId: USER_ID,
      decidedAt: new Date(),
    } as never);
    const result = await acceptAiSuggestion({ orgId: ORG_ID, suggestionId: SUG_ID });
    expect(result.status).toBe("ACCEPTED");
    expect(vi.mocked(createAuditEvent)).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ai.suggestion.accepted" }),
    );
  });

  it("marks suggestion as EDITED when different content is provided", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(mockAiSuggestion as never);
    vi.mocked(db.aiSuggestion.update).mockResolvedValueOnce({
      ...mockAiSuggestion,
      status: "EDITED",
      editedContent: "Net 60",
      decidedByUserId: USER_ID,
      decidedAt: new Date(),
    } as never);
    const result = await acceptAiSuggestion({
      orgId: ORG_ID,
      suggestionId: SUG_ID,
      editedContent: "Net 60",
    });
    expect(result.status).toBe("EDITED");
    expect(result.editedContent).toBe("Net 60");
  });

  it("writes packet summary when PACKET_SUMMARY suggestion is accepted", async () => {
    const packetSuggestion = {
      ...mockAiSuggestion,
      kind: "PACKET_SUMMARY",
      packetId: PACKET_ID,
      dealId: DEAL_ID,
    };
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(packetSuggestion as never);
    vi.mocked(db.aiSuggestion.update).mockResolvedValueOnce({
      ...packetSuggestion,
      status: "ACCEPTED",
      decidedByUserId: USER_ID,
      decidedAt: new Date(),
    } as never);
    vi.mocked(db.packet.updateMany).mockResolvedValueOnce({ count: 1 } as never);

    await acceptAiSuggestion({ orgId: ORG_ID, suggestionId: SUG_ID });

    expect(vi.mocked(db.packet.updateMany)).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: PACKET_ID }),
        data: expect.objectContaining({ summaryAiGenerated: true }),
      }),
    );
  });
});

// ─── rejectAiSuggestion ───────────────────────────────────────────────────────

describe("rejectAiSuggestion", () => {
  it("enforces review:resolve permission", async () => {
    vi.mocked(requireOrgAccess).mockRejectedValueOnce(new ForbiddenError("review:resolve"));
    await expect(
      rejectAiSuggestion({ orgId: ORG_ID, suggestionId: SUG_ID }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("throws NotFoundError when suggestion does not exist", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(null);
    await expect(
      rejectAiSuggestion({ orgId: ORG_ID, suggestionId: SUG_ID }),
    ).rejects.toThrow(NotFoundError);
  });

  it("marks suggestion as REJECTED and stores reviewer note", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(mockAiSuggestion as never);
    vi.mocked(db.aiSuggestion.update).mockResolvedValueOnce({
      ...mockAiSuggestion,
      status: "REJECTED",
      reviewerNote: "Not applicable",
      decidedByUserId: USER_ID,
      decidedAt: new Date(),
    } as never);

    const result = await rejectAiSuggestion({
      orgId: ORG_ID,
      suggestionId: SUG_ID,
      reviewerNote: "Not applicable",
    });
    expect(result.status).toBe("REJECTED");
    expect(result.reviewerNote).toBe("Not applicable");
    expect(vi.mocked(createAuditEvent)).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ai.suggestion.rejected" }),
    );
  });
});

// ─── getAiSourceSnippets ──────────────────────────────────────────────────────

describe("getAiSourceSnippets", () => {
  it("enforces deal:read permission", async () => {
    vi.mocked(requireOrgAccess).mockRejectedValueOnce(new ForbiddenError("deal:read"));
    await expect(getAiSourceSnippets(ORG_ID, SUG_ID)).rejects.toThrow(ForbiddenError);
  });

  it("returns empty array when suggestion has no source snippet", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce({
      ...mockAiSuggestion,
      sourceSnippet: null,
    } as never);
    const result = await getAiSourceSnippets(ORG_ID, SUG_ID);
    expect(result).toEqual([]);
  });

  it("returns snippet text array when present", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(mockAiSuggestion as never);
    const result = await getAiSourceSnippets(ORG_ID, SUG_ID);
    expect(result).toEqual(["payment shall be made within 30 days"]);
  });
});

// ─── extractDocumentTerms (worker-side) ──────────────────────────────────────

describe("extractDocumentTerms", () => {
  const baseInput = {
    documentId: DOC_ID,
    dealId: DEAL_ID,
    orgId: ORG_ID,
    documentText: "This agreement requires payment within 30 days.",
    context: {
      orgId: ORG_ID,
      dealId: DEAL_ID,
      athleteName: "John Doe",
      athleteSport: "Football",
      athleteEligibilityStatus: "Eligible",
      dealTitle: "Endorsement Deal",
      dealCategory: "ENDORSEMENT",
      counterpartyName: "Acme Corp",
      compensationValue: 10000,
      compensationStructure: "FLAT_FEE",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      openIssueCount: 0,
      documentCount: 1,
      deliverableCount: 2,
    },
  };

  it("returns typed failure result when LLM key is absent (not exception)", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: false,
      raw: null,
      failureReason: "OPENAI_API_KEY not configured",
      latencyMs: 5,
      modelId: "gpt-4o-mini",
    });

    const result = await extractDocumentTerms(baseInput);
    expect(result.success).toBe(false);
    expect(result.keyTerms).toEqual([]);
    expect(result.failureReason).toContain("OPENAI_API_KEY");
  });

  it("returns typed failure when LLM returns malformed JSON", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: true,
      raw: "not valid json {{{",
      latencyMs: 100,
      modelId: "gpt-4o-mini",
    });

    const result = await extractDocumentTerms(baseInput);
    expect(result.success).toBe(false);
    expect(result.failureReason).toContain("parse");
  });

  it("truncates oversized document text without throwing", async () => {
    const oversized = "x".repeat(100_000);
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: true,
      raw: JSON.stringify({ keyTerms: [] }),
      latencyMs: 80,
      modelId: "gpt-4o-mini",
    });

    const result = await extractDocumentTerms({ ...baseInput, documentText: oversized });
    expect(result.success).toBe(true);
    const callArgs = vi.mocked(callChatCompletion).mock.calls[0]!;
    expect(callArgs[1]!.length).toBeLessThan(60_000);
  });

  it("returns empty keyTerms for empty document text", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: true,
      raw: JSON.stringify({ keyTerms: [] }),
      latencyMs: 60,
      modelId: "gpt-4o-mini",
    });

    const result = await extractDocumentTerms({ ...baseInput, documentText: "" });
    expect(result.success).toBe(true);
    expect(result.keyTerms).toEqual([]);
  });

  it("maps model output to typed ExtractedItem with source snippet", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: true,
      raw: JSON.stringify({
        keyTerms: [
          {
            label: "Payment Term",
            content: "Net 30",
            sourceSnippet: "payment within 30 days",
          },
        ],
      }),
      latencyMs: 120,
      modelId: "gpt-4o-mini",
    });

    const result = await extractDocumentTerms(baseInput);
    expect(result.success).toBe(true);
    expect(result.keyTerms).toHaveLength(1);
    expect(result.keyTerms[0]!.label).toBe("Payment Term");
    expect(result.keyTerms[0]!.sourceSnippet?.text).toBe("payment within 30 days");
  });
});

// ─── extractDocumentClauses ────────────────────────────────────────────────────

describe("extractDocumentClauses", () => {
  const baseInput = {
    documentId: DOC_ID,
    dealId: DEAL_ID,
    orgId: ORG_ID,
    documentText: "Licensee shall not sub-license the rights granted herein.",
    context: {
      orgId: ORG_ID,
      dealId: DEAL_ID,
      athleteName: "Jane Smith",
      athleteSport: "Basketball",
      athleteEligibilityStatus: "Eligible",
      dealTitle: "Licensing Deal",
      dealCategory: "LICENSING",
      counterpartyName: "Brand Co",
      compensationValue: 5000,
      compensationStructure: "ROYALTY",
      startDate: null,
      endDate: null,
      openIssueCount: 0,
      documentCount: 1,
      deliverableCount: 1,
    },
  };

  it("returns typed failure when LLM call fails", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: false,
      raw: null,
      failureReason: "Network timeout",
      latencyMs: 5000,
      modelId: "gpt-4o-mini",
    });

    const result = await extractDocumentClauses(baseInput);
    expect(result.success).toBe(false);
    expect(result.clauses).toEqual([]);
    expect(result.redFlags).toEqual([]);
  });

  it("maps red flags with correct severity levels", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: true,
      raw: JSON.stringify({
        clauses: [],
        redFlags: [
          {
            label: "Sub-licensing prohibition",
            content: "No sub-licensing allowed without written consent",
            severity: "HIGH",
            sourceSnippet: "Licensee shall not sub-license",
          },
        ],
      }),
      latencyMs: 150,
      modelId: "gpt-4o-mini",
    });

    const result = await extractDocumentClauses(baseInput);
    expect(result.redFlags).toHaveLength(1);
    expect(result.redFlags[0]!.severity).toBe("HIGH");
    expect(result.redFlags[0]!.sourceSnippet?.text).toBe("Licensee shall not sub-license");
  });

  it("defaults unknown severity to MEDIUM", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: true,
      raw: JSON.stringify({
        clauses: [],
        redFlags: [{ label: "Issue", content: "Some issue", severity: "EXTREME", sourceSnippet: null }],
      }),
      latencyMs: 100,
      modelId: "gpt-4o-mini",
    });

    const result = await extractDocumentClauses(baseInput);
    expect(result.redFlags[0]!.severity).toBe("MEDIUM");
  });
});

// ─── draftPacketSummary ───────────────────────────────────────────────────────

describe("draftPacketSummary", () => {
  const context = {
    orgId: ORG_ID,
    packetId: PACKET_ID,
    dealId: DEAL_ID,
    athleteName: "John Doe",
    dealTitle: "Endorsement",
    dealCategory: "ENDORSEMENT",
    openIssueCount: 1,
    resolvedIssueCount: 2,
    documentCount: 3,
    summaryJson: null,
  };

  it("returns typed failure when LLM fails", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: false,
      raw: null,
      failureReason: "API error 500",
      latencyMs: 200,
      modelId: "gpt-4o-mini",
    });

    const result = await draftPacketSummary({ dealId: DEAL_ID, packetId: PACKET_ID, orgId: ORG_ID, context });
    expect(result.success).toBe(false);
    expect(result.narrativeSummary).toBeNull();
  });

  it("returns narrative summary from model output", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: true,
      raw: JSON.stringify({
        narrativeSummary: "This is a $10,000 endorsement deal for John Doe with Acme Corp.",
      }),
      latencyMs: 200,
      modelId: "gpt-4o-mini",
    });

    const result = await draftPacketSummary({ dealId: DEAL_ID, packetId: PACKET_ID, orgId: ORG_ID, context });
    expect(result.success).toBe(true);
    expect(result.narrativeSummary).toContain("John Doe");
  });
});

// ─── suggestIncompleteSubmissionQuestions ─────────────────────────────────────

describe("suggestIncompleteSubmissionQuestions", () => {
  const context = {
    orgId: ORG_ID,
    dealId: DEAL_ID,
    athleteName: "John Doe",
    athleteSport: "Football",
    athleteEligibilityStatus: "Eligible",
    dealTitle: "Endorsement",
    dealCategory: "ENDORSEMENT",
    counterpartyName: null,
    compensationValue: null,
    compensationStructure: null,
    startDate: null,
    endDate: null,
    openIssueCount: 0,
    documentCount: 0,
    deliverableCount: 0,
  };

  it("returns questions for incomplete fields", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: true,
      raw: JSON.stringify({
        followUpQuestions: [
          { question: "Who is the counterparty?", missingField: "counterpartyName" },
          { question: "What is the compensation amount?", missingField: "compensationValue" },
        ],
      }),
      latencyMs: 100,
      modelId: "gpt-4o-mini",
    });

    const result = await suggestIncompleteSubmissionQuestions({
      dealId: DEAL_ID,
      packetId: PACKET_ID,
      orgId: ORG_ID,
      context,
    });

    expect(result.success).toBe(true);
    expect(result.followUpQuestions).toHaveLength(2);
    expect(result.followUpQuestions[0]!.question).toBe("Who is the counterparty?");
  });

  it("returns typed failure on LLM error without throwing", async () => {
    vi.mocked(callChatCompletion).mockResolvedValueOnce({
      success: false,
      raw: null,
      failureReason: "Rate limit exceeded",
      latencyMs: 50,
      modelId: "gpt-4o-mini",
    });

    const result = await suggestIncompleteSubmissionQuestions({
      dealId: DEAL_ID,
      packetId: PACKET_ID,
      orgId: ORG_ID,
      context,
    });

    expect(result.success).toBe(false);
    expect(result.followUpQuestions).toEqual([]);
  });
});

// ─── buildAiContextForDeal ────────────────────────────────────────────────────

describe("buildAiContextForDeal", () => {
  it("returns null when deal not found", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce(null);
    const result = await buildAiContextForDeal(ORG_ID, DEAL_ID);
    expect(result).toBeNull();
  });

  it("returns sanitised context without secrets", async () => {
    vi.mocked(db.deal.findFirst).mockResolvedValueOnce({
      id: DEAL_ID,
      organizationId: ORG_ID,
      title: "Test Deal",
      category: "ENDORSEMENT",
      counterpartyName: "Acme Corp",
      compensationValue: { toNumber: () => 10000 },
      compensationStructure: "FLAT_FEE",
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-12-31"),
      athlete: {
        id: "ath-1",
        firstName: "John",
        lastName: "Doe",
        sport: "Football",
        eligibilityStatus: "ELIGIBLE",
      },
      _count: { documents: 2, deliverables: 3, riskIssues: 1 },
    } as never);

    const ctx = await buildAiContextForDeal(ORG_ID, DEAL_ID);
    expect(ctx).not.toBeNull();
    expect(ctx!.dealId).toBe(DEAL_ID);
    expect(ctx!.orgId).toBe(ORG_ID);
    expect(ctx!.athleteName).toBe("John Doe");
    expect(ctx!.compensationValue).toBe(10000);
    expect(JSON.stringify(ctx)).not.toContain("password");
    expect(JSON.stringify(ctx)).not.toContain("apiKey");
  });
});

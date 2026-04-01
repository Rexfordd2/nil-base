/**
 * Integration tests: ai-assist org isolation.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ForbiddenError } from "@/lib/errors";

vi.mock("@/lib/database", () => ({
  db: {
    aiSuggestion: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    aiRun: {
      create: vi.fn(),
      update: vi.fn(),
    },
    deal: { findFirst: vi.fn() },
    packet: { updateMany: vi.fn() },
    document: { updateMany: vi.fn() },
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

import { db } from "@/lib/database";
import { requireOrgAccess } from "@/lib/auth";
import {
  listAiSuggestionsForDeal,
  acceptAiSuggestion,
  rejectAiSuggestion,
  getAiSourceSnippets,
} from "@/modules/ai-assist/service";

const ORG_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const USER_A = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const SUG_CROSS_ORG = "dddddddd-dddd-dddd-dddd-dddddddddddd";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireOrgAccess).mockResolvedValue({
    orgId: ORG_A,
    user: { userId: USER_A },
    role: "admin",
  } as never);
  vi.mocked(createAuditEvent).mockResolvedValue(undefined as never);
  vi.mocked(db.aiRun.create).mockResolvedValue({
    id: "22222222-2222-2222-2222-222222222222",
    organizationId: ORG_A,
    jobType: "DOCUMENT_EXTRACTION",
    status: "PENDING",
    documentId: null,
    dealId: null,
    packetId: null,
    failureReason: null,
    latencyMs: null,
    modelId: null,
    createdAt: new Date(),
  } as never);
  vi.mocked(db.aiRun.update).mockResolvedValue({
    id: "22222222-2222-2222-2222-222222222222",
    organizationId: ORG_A,
    jobType: "DOCUMENT_EXTRACTION",
    status: "COMPLETED",
    documentId: null,
    dealId: null,
    packetId: null,
    failureReason: null,
    latencyMs: 100,
    modelId: "gpt-4o-mini",
    createdAt: new Date(),
  } as never);
});

import { createAuditEvent } from "@/modules/audit";

describe("listAiSuggestionsForDeal — org isolation", () => {
  it("passes organizationId in the query where clause", async () => {
    vi.mocked(db.aiSuggestion.findMany).mockResolvedValueOnce([]);
    await listAiSuggestionsForDeal(ORG_A, "33333333-3333-3333-3333-333333333333");
    const callArgs = vi.mocked(db.aiSuggestion.findMany).mock.calls[0]![0] as {
      where: Record<string, unknown>;
    };
    expect(callArgs.where).toMatchObject({ organizationId: ORG_A });
  });

  it("does NOT return ORG_B suggestions when querying for ORG_A", async () => {
    vi.mocked(db.aiSuggestion.findMany).mockResolvedValueOnce([
      {
        id: "sug-a",
        organizationId: ORG_A,
        runId: "22222222-2222-2222-2222-222222222222",
        dealId: "33333333-3333-3333-3333-333333333333",
        documentId: null,
        packetId: null,
        kind: "KEY_TERM",
        label: "A term",
        content: "Value A",
        sourceSnippet: null,
        editedContent: null,
        status: "PENDING_REVIEW",
        reviewerNote: null,
        decidedByUserId: null,
        decidedAt: null,
        createdAt: new Date(),
      },
    ] as never);

    const results = await listAiSuggestionsForDeal(ORG_A, "33333333-3333-3333-3333-333333333333");
    expect(results.every((r) => r.orgId === ORG_A)).toBe(true);
    expect(results.some((r) => r.orgId === ORG_B)).toBe(false);
  });
});

describe("acceptAiSuggestion — org isolation", () => {
  it("cannot accept a suggestion from a different org", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(null);

    const { NotFoundError } = await import("@/lib/errors");
    await expect(
      acceptAiSuggestion({ orgId: ORG_A, suggestionId: SUG_CROSS_ORG }),
    ).rejects.toThrow(NotFoundError);
  });
});

describe("rejectAiSuggestion — org isolation", () => {
  it("cannot reject a suggestion from a different org", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(null);

    const { NotFoundError } = await import("@/lib/errors");
    await expect(
      rejectAiSuggestion({ orgId: ORG_A, suggestionId: SUG_CROSS_ORG }),
    ).rejects.toThrow(NotFoundError);
  });
});

describe("getAiSourceSnippets — org isolation", () => {
  it("returns empty array when suggestion belongs to another org", async () => {
    vi.mocked(db.aiSuggestion.findFirst).mockResolvedValueOnce(null);
    const result = await getAiSourceSnippets(ORG_A, SUG_CROSS_ORG);
    expect(result).toEqual([]);
    expect(vi.mocked(db.aiSuggestion.findFirst)).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_A }),
      }),
    );
  });
});

describe("requireOrgAccess — auth bypass prevention", () => {
  it("does not allow unauthenticated callers to list suggestions", async () => {
    vi.mocked(requireOrgAccess).mockRejectedValueOnce(new ForbiddenError("deal:read"));
    await expect(listAiSuggestionsForDeal(ORG_A, "33333333-3333-3333-3333-333333333333")).rejects.toThrow(ForbiddenError);
  });

  it("does not allow unauthenticated callers to accept suggestions", async () => {
    vi.mocked(requireOrgAccess).mockRejectedValueOnce(new ForbiddenError("review:resolve"));
    await expect(
      acceptAiSuggestion({ orgId: ORG_A, suggestionId: "11111111-1111-1111-1111-111111111111" }),
    ).rejects.toThrow(ForbiddenError);
  });
});

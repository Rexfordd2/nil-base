/**
 * Integration tests for export org isolation and service contracts.
 *
 * Tests that:
 * - listPacketExports only returns artifacts for the requested org
 * - getPacketExportById throws NotFoundError for wrong org
 * - generatePacketExport emits required audit events
 * - FAILED status is honestly reported when storage fails
 *
 * Uses vi.mock to avoid needing a live DB or S3.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Hoisted mocks (declared before vi.mock hoisting runs) ────────────────────

const {
  mockRequireOrgAccess,
  mockFindByPacket,
  mockFindById,
  mockInsert,
  mockUpdateReady,
  mockUpdateFailed,
  mockUploadArtifact,
  mockCreateAuditEvent,
  mockAddTimelineEvent,
  mockCreateTimelineEvent,
  mockEmitWorkflowNotification,
  mockDbPacketFirst,
  mockBuildStorageKey,
  mockStorageDownloadUrl,
} = vi.hoisted(() => ({
  mockRequireOrgAccess: vi.fn(),
  mockFindByPacket: vi.fn(),
  mockFindById: vi.fn(),
  mockInsert: vi.fn(),
  mockUpdateReady: vi.fn(),
  mockUpdateFailed: vi.fn(),
  mockUploadArtifact: vi.fn(),
  mockCreateAuditEvent: vi.fn(),
  mockAddTimelineEvent: vi.fn(),
  mockCreateTimelineEvent: vi.fn(),
  mockEmitWorkflowNotification: vi.fn(),
  mockDbPacketFirst: vi.fn(),
  mockBuildStorageKey: vi.fn().mockReturnValue("orgs/org-1/export-artifacts/ea-1/export.json"),
  mockStorageDownloadUrl: vi.fn().mockResolvedValue("https://signed-url.example.com/export.json"),
}));

vi.mock("@/lib/auth", () => ({
  requireOrgAccess: mockRequireOrgAccess,
}));

vi.mock("@/modules/exports/queries", () => ({
  findExportArtifactsByPacket: mockFindByPacket,
  findExportArtifactById: mockFindById,
  insertExportArtifact: mockInsert,
  updateExportArtifactReady: mockUpdateReady,
  updateExportArtifactFailed: mockUpdateFailed,
  findExportArtifactsByDeal: vi.fn().mockResolvedValue([]),
  updateExportArtifactProcessing: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({
  buildStorageKey: mockBuildStorageKey,
  generateDownloadUrl: mockStorageDownloadUrl,
  uploadArtifact: mockUploadArtifact,
}));

vi.mock("@/modules/audit", () => ({
  createAuditEvent: mockCreateAuditEvent,
  listAuditEvents: vi.fn().mockResolvedValue({ events: [], total: 0 }),
}));

vi.mock("@/modules/audit/transactional", () => ({
  appendTransactionalAudit: mockCreateAuditEvent,
  writeStrictAudit: mockCreateAuditEvent,
  SYSTEM_ACTORS: {},
}));

vi.mock("@/modules/timeline", () => ({
  addTimelineEvent: mockAddTimelineEvent,
  createTimelineEvent: mockCreateTimelineEvent,
}));

vi.mock("@/modules/notifications", () => ({
  emitWorkflowNotification: mockEmitWorkflowNotification,
  NOTIFICATION_TYPES: {
    "export.generated": "export.generated",
    "export.failed": "export.failed",
  },
}));

vi.mock("@/lib/database", () => ({
  db: {
    packet: { findFirst: mockDbPacketFirst },
    $transaction: async (fn: (tx: unknown) => unknown) => fn({}),
  },
  withOrgScope: (orgId: string) => ({ organizationId: orgId }),
}));

import {
  listPacketExports,
  getPacketExportById,
  generatePacketExport,
  getExportDownloadUrl,
} from "@/modules/exports/service";
import { NotFoundError } from "@/lib/errors";

const EA_ID   = "00000000-0000-0000-0000-000000000001";
const PKT_ID  = "00000000-0000-0000-0000-000000000002";
const DEAL_ID = "00000000-0000-0000-0000-000000000003";
const ATH_ID  = "00000000-0000-0000-0000-000000000004";
const ORG_ID  = "00000000-0000-0000-0000-000000000005";
const USER_ID = "00000000-0000-0000-0000-000000000006";

const makeArtifact = (overrides = {}) => ({
  id: EA_ID,
  organizationId: ORG_ID,
  type: "PACKET_PDF",
  status: "READY",
  packetId: PKT_ID,
  dealId: DEAL_ID,
  athleteId: ATH_ID,
  storageKey: `orgs/${ORG_ID}/export-artifacts/${EA_ID}/export.json`,
  mimeType: "application/json",
  filename: "export.json",
  metadataJson: null,
  failureReason: null,
  requestedByUserId: USER_ID,
  completedAt: new Date(),
  failedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireOrgAccess.mockResolvedValue({ user: { userId: USER_ID }, orgId: ORG_ID, role: "ADVISOR" });
  mockCreateAuditEvent.mockResolvedValue(undefined);
  mockAddTimelineEvent.mockResolvedValue(undefined);
  mockCreateTimelineEvent.mockResolvedValue(undefined);
  mockEmitWorkflowNotification.mockResolvedValue(undefined);
});

// ─── listPacketExports ────────────────────────────────────────────────────────

describe("listPacketExports", () => {
  it("returns empty array when no exports exist for packet", async () => {
    mockFindByPacket.mockResolvedValue([]);
    const result = await listPacketExports(ORG_ID, PKT_ID);
    expect(result).toEqual([]);
  });

  it("only queries artifacts for the given orgId+packetId pair", async () => {
    mockFindByPacket.mockResolvedValue([makeArtifact()]);
    await listPacketExports(ORG_ID, PKT_ID);
    expect(mockFindByPacket).toHaveBeenCalledWith(PKT_ID, ORG_ID);
  });

  it("maps rows to ExportArtifactRecord shape with orgId", async () => {
    mockFindByPacket.mockResolvedValue([makeArtifact()]);
    const result = await listPacketExports(ORG_ID, PKT_ID);
    const first = result[0];
    expect(first?.orgId).toBe(ORG_ID);
    expect(first?.type).toBe("PACKET_PDF");
  });
});

// ─── getPacketExportById ──────────────────────────────────────────────────────

describe("getPacketExportById", () => {
  it("throws NotFoundError when artifact does not exist for org", async () => {
    mockFindById.mockResolvedValue(null);
    await expect(
      getPacketExportById(ORG_ID, "00000000-0000-0000-0000-999999999999"),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("returns the artifact when found", async () => {
    mockFindById.mockResolvedValue(makeArtifact());
    const result = await getPacketExportById(ORG_ID, EA_ID);
    expect(result.id).toBe(EA_ID);
  });
});

// ─── generatePacketExport — audit events ─────────────────────────────────────

describe("generatePacketExport audit events", () => {
  const packetRow = {
    id: PKT_ID,
    version: 1,
    dealId: DEAL_ID,
    organizationId: ORG_ID,
    summaryJson: null,
    evidenceChecklistJson: null,
    manifestJson: null,
    includedDocumentIds: ["00000000-0000-0000-0000-000000000099"],
    dealRevisionNumber: 1,
    generatedById: USER_ID,
    exportedAt: null,
    createdAt: new Date(),
    deal: {
      id: DEAL_ID,
      title: "Test Deal",
      category: "ENDORSEMENT",
      status: "DRAFT",
      counterpartyName: "Brand Co",
      compensationValue: 5000,
      compensationStructure: "FLAT_FEE",
      athleteId: ATH_ID,
    },
  };

  it("emits packet.export.requested on success", async () => {
    mockDbPacketFirst.mockResolvedValue(packetRow);
    mockInsert.mockResolvedValue(makeArtifact({ status: "QUEUED" }));
    mockUploadArtifact.mockResolvedValue(undefined);
    mockUpdateReady.mockResolvedValue(makeArtifact({ status: "READY" }));

    await generatePacketExport({ orgId: ORG_ID, packetId: PKT_ID, dealId: DEAL_ID, athleteId: ATH_ID });

    const requestedCall = mockCreateAuditEvent.mock.calls.find(
      (c) => c[0]?.action === "packet.export.requested" || c[1]?.action === "packet.export.requested",
    );
    expect(requestedCall).toBeDefined();
  });

  it("emits packet.export.generated when upload succeeds", async () => {
    mockDbPacketFirst.mockResolvedValue(packetRow);
    mockInsert.mockResolvedValue(makeArtifact({ status: "QUEUED" }));
    mockUploadArtifact.mockResolvedValue(undefined);
    mockUpdateReady.mockResolvedValue(makeArtifact({ status: "READY" }));

    await generatePacketExport({ orgId: ORG_ID, packetId: PKT_ID, dealId: DEAL_ID, athleteId: ATH_ID });

    const generatedCall = mockCreateAuditEvent.mock.calls.find(
      (c) => c[0]?.action === "packet.export.generated" || c[1]?.action === "packet.export.generated",
    );
    expect(generatedCall).toBeDefined();
    expect((generatedCall?.[0]?.after ?? generatedCall?.[1]?.after)?.status).toBe("READY");
  });

  it("emits packet.export.failed and marks FAILED when storage throws", async () => {
    mockDbPacketFirst.mockResolvedValue(packetRow);
    mockInsert.mockResolvedValue(makeArtifact({ status: "QUEUED" }));
    mockUploadArtifact.mockRejectedValue(new Error("S3 unavailable"));
    mockUpdateFailed.mockResolvedValue(makeArtifact({ status: "FAILED", failureReason: "S3 unavailable" }));

    const result = await generatePacketExport({ orgId: ORG_ID, packetId: PKT_ID, dealId: DEAL_ID });

    expect(result.status).toBe("FAILED");
    expect(result.failureReason).toBe("S3 unavailable");

    const failedCall = mockCreateAuditEvent.mock.calls.find(
      (c) => c[0]?.action === "packet.export.failed" || c[1]?.action === "packet.export.failed",
    );
    expect(failedCall).toBeDefined();
  });

  it("emits EXPORT_GENERATED timeline event when athleteId is present", async () => {
    mockDbPacketFirst.mockResolvedValue(packetRow);
    mockInsert.mockResolvedValue(makeArtifact({ status: "QUEUED" }));
    mockUploadArtifact.mockResolvedValue(undefined);
    mockUpdateReady.mockResolvedValue(makeArtifact({ status: "READY" }));

    await generatePacketExport({ orgId: ORG_ID, packetId: PKT_ID, dealId: DEAL_ID, athleteId: ATH_ID });

    expect(mockCreateTimelineEvent).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "EXPORT_GENERATED" }),
    );
  });

  it("does NOT emit timeline event when no athleteId", async () => {
    mockDbPacketFirst.mockResolvedValue(packetRow);
    mockInsert.mockResolvedValue(makeArtifact({ status: "QUEUED" }));
    mockUploadArtifact.mockResolvedValue(undefined);
    mockUpdateReady.mockResolvedValue(makeArtifact({ status: "READY" }));

    await generatePacketExport({ orgId: ORG_ID, packetId: PKT_ID, dealId: DEAL_ID });

    expect(mockCreateTimelineEvent).not.toHaveBeenCalled();
  });
});

// ─── getExportDownloadUrl ─────────────────────────────────────────────────────

describe("getExportDownloadUrl", () => {
  const MISSING_ID = "00000000-0000-0000-0000-999999999999";

  it("throws NotFoundError for unknown artifact", async () => {
    mockFindById.mockResolvedValue(null);
    await expect(getExportDownloadUrl(ORG_ID, MISSING_ID)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("throws ValidationError when artifact is not READY", async () => {
    mockFindById.mockResolvedValue(makeArtifact({ status: "QUEUED", storageKey: null }));
    const { ValidationError } = await import("@/lib/errors");
    await expect(getExportDownloadUrl(ORG_ID, EA_ID)).rejects.toBeInstanceOf(ValidationError);
  });

  it("returns signed URL and artifact for READY artifact", async () => {
    mockFindById.mockResolvedValue(makeArtifact());
    const { url, artifact } = await getExportDownloadUrl(ORG_ID, EA_ID);
    expect(url).toBe("https://signed-url.example.com/export.json");
    expect(artifact.status).toBe("READY");
  });

  // ── Security: malformed ID rejection ─────────────────────────────────────

  it("throws ValidationError for a non-UUID exportId (malformed input hardening)", async () => {
    const { ValidationError } = await import("@/lib/errors");
    await expect(
      getExportDownloadUrl(ORG_ID, "../../etc/passwd"),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockFindById).not.toHaveBeenCalled();
  });

  it("throws ValidationError for empty-string exportId", async () => {
    const { ValidationError } = await import("@/lib/errors");
    await expect(
      getExportDownloadUrl(ORG_ID, ""),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockFindById).not.toHaveBeenCalled();
  });

  it("throws ValidationError for SQL-injection-like exportId", async () => {
    const { ValidationError } = await import("@/lib/errors");
    await expect(
      getExportDownloadUrl(ORG_ID, "'; DROP TABLE export_artifacts; --"),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockFindById).not.toHaveBeenCalled();
  });

  it("does not query DB when org ID is also malformed", async () => {
    const { ValidationError } = await import("@/lib/errors");
    mockRequireOrgAccess.mockResolvedValue({ user: { userId: "u1" } });
    await expect(
      getExportDownloadUrl(ORG_ID, "not-a-uuid-at-all"),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockFindById).not.toHaveBeenCalled();
  });
});

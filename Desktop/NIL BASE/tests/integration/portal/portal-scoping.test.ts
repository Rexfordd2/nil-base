/**
 * Integration tests for portal service org isolation and athlete scoping.
 *
 * Covers:
 * - createMissingItemTask requires portal:task:create permission
 * - createMissingItemTask verifies deal belongs to org before creating
 * - listAthleteTasks uses requireAthletePortalContext (ownership-linked)
 * - submitMissingItemEvidence rejects cross-athlete task access
 * - approveAthleteAction rejects tasks of wrong type
 * - rejectAthleteSubmission requires portal:task:review permission
 * - Audit events emitted on all writes
 *
 * Uses vi.mock — no live DB or S3.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Hoisted mocks ────────────────────────────────────────────────────────────

const {
  mockRequireOrgAccess,
  mockRequireAthletePortalContext,
  mockInsertPortalTask,
  mockFindPortalTask,
  mockFindPortalTasksByAthlete,
  mockFindPortalTasksByDeal,
  mockUpdateComplete,
  mockUpdateRejected,
  mockCountPending,
  mockCreateAuditEvent,
  mockAddTimelineEvent,
  mockCreateTimelineEvent,
  mockEmitWorkflowNotification,
  mockGenerateUploadUrl,
  mockBuildStorageKey,
  mockDbDocumentCreate,
  mockDbDealFirst,
} = vi.hoisted(() => ({
  mockRequireOrgAccess: vi.fn(),
  mockRequireAthletePortalContext: vi.fn(),
  mockInsertPortalTask: vi.fn(),
  mockFindPortalTask: vi.fn(),
  mockFindPortalTasksByAthlete: vi.fn(),
  mockFindPortalTasksByDeal: vi.fn(),
  mockUpdateComplete: vi.fn(),
  mockUpdateRejected: vi.fn(),
  mockCountPending: vi.fn(),
  mockCreateAuditEvent: vi.fn(),
  mockAddTimelineEvent: vi.fn(),
  mockCreateTimelineEvent: vi.fn(),
  mockEmitWorkflowNotification: vi.fn(),
  mockGenerateUploadUrl: vi.fn(),
  mockBuildStorageKey: vi.fn(),
  mockDbDocumentCreate: vi.fn(),
  mockDbDealFirst: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireOrgAccess: mockRequireOrgAccess,
}));

vi.mock("@/lib/auth/require-athlete-portal-context", () => ({
  requireAthletePortalContext: mockRequireAthletePortalContext,
}));

vi.mock("@/modules/portal/queries", () => ({
  insertPortalTask: mockInsertPortalTask,
  findPortalTask: mockFindPortalTask,
  findPortalTasksByAthlete: mockFindPortalTasksByAthlete,
  findPortalTasksByDeal: mockFindPortalTasksByDeal,
  updatePortalTaskComplete: mockUpdateComplete,
  updatePortalTaskRejected: mockUpdateRejected,
  countPendingTasksByAthlete: mockCountPending,
}));

vi.mock("@/modules/audit", () => ({
  createAuditEvent: mockCreateAuditEvent,
}));

vi.mock("@/modules/audit/transactional", () => ({
  appendTransactionalAudit: mockCreateAuditEvent,
  writeStrictAudit: vi.fn(),
  SYSTEM_ACTORS: {},
}));

vi.mock("@/modules/timeline", () => ({
  addTimelineEvent: mockAddTimelineEvent,
  createTimelineEvent: mockCreateTimelineEvent,
}));

vi.mock("@/modules/notifications", () => ({
  emitWorkflowNotification: mockEmitWorkflowNotification,
  NOTIFICATION_TYPES: {
    "deal.status.changed": "deal.status.changed",
    "reviewer.assigned": "reviewer.assigned",
    "risk.issue.created": "risk.issue.created",
    "risk.issue.resolved": "risk.issue.resolved",
    "packet.generated": "packet.generated",
    "export.generated": "export.generated",
    "export.failed": "export.failed",
    "athlete.task.created": "athlete.task.created",
    "athlete.evidence.submitted": "athlete.evidence.submitted",
    "athlete.action.approved": "athlete.action.approved",
    "athlete.action.rejected": "athlete.action.rejected",
  },
}));

vi.mock("@/lib/storage", () => ({
  generateUploadUrl: mockGenerateUploadUrl,
  buildStorageKey: mockBuildStorageKey,
}));

vi.mock("@/lib/database", () => ({
  db: {
    deal: { findFirst: mockDbDealFirst, findMany: vi.fn().mockResolvedValue([]) },
    document: { create: mockDbDocumentCreate },
    athlete: { findFirst: vi.fn().mockResolvedValue(null) },
    auditEvent: { create: vi.fn() },
    $transaction: async (fn: (tx: {
      document: { create: typeof mockDbDocumentCreate };
      auditEvent: { create: ReturnType<typeof vi.fn> };
    }) => unknown) =>
      fn({
        document: { create: mockDbDocumentCreate },
        auditEvent: { create: vi.fn() },
      }),
  },
  withOrgScope: (orgId: string) => ({ organizationId: orgId }),
}));

import {
  createMissingItemTask,
  listAthleteTasks,
  submitMissingItemEvidence,
  approveAthleteAction,
  rejectAthleteSubmission,
} from "@/modules/portal/service";
import { NotFoundError, ValidationError, ForbiddenError } from "@/lib/errors";

const TASK_ID    = "00000000-0000-0000-0000-000000000001";
const ORG_ID     = "00000000-0000-0000-0000-000000000002";
const ATH_ID     = "00000000-0000-0000-0000-000000000003";
const DEAL_ID    = "00000000-0000-0000-0000-000000000004";
const USER_ID    = "00000000-0000-0000-0000-000000000005";
const ATH_USER   = "00000000-0000-0000-0000-000000000006";
const OTHER_ATH  = "00000000-0000-0000-0000-000000000007";
const MISSING_ID = "00000000-0000-0000-0000-999999999999";

const makeTask = (overrides = {}) => ({
  id: TASK_ID,
  organizationId: ORG_ID,
  athleteId: ATH_ID,
  dealId: DEAL_ID,
  packetId: null,
  type: "MISSING_EVIDENCE",
  status: "PENDING",
  title: "Upload ID",
  description: null,
  checklistCode: null,
  requestedDocumentLabel: null,
  requiresApproval: false,
  dueDate: null,
  createdByUserId: USER_ID,
  completedAt: null,
  rejectedAt: null,
  rejectionReason: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  documents: [],
  ...overrides,
});

const portalCtx = {
  userId: ATH_USER,
  orgId: ORG_ID,
  athleteId: ATH_ID,
  athleteFirstName: "Jane",
  athleteLastName: "Doe",
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireOrgAccess.mockResolvedValue({ user: { userId: USER_ID }, orgId: ORG_ID, role: "ADVISOR" });
  mockRequireAthletePortalContext.mockResolvedValue(portalCtx);
  mockCreateAuditEvent.mockResolvedValue(undefined);
  mockAddTimelineEvent.mockResolvedValue(undefined);
  mockCreateTimelineEvent.mockResolvedValue(undefined);
  mockEmitWorkflowNotification.mockResolvedValue(undefined);
});

// ─── createMissingItemTask ────────────────────────────────────────────────────

describe("createMissingItemTask", () => {
  it("requires portal:task:create permission", async () => {
    mockRequireOrgAccess.mockRejectedValue(new ForbiddenError("Forbidden"));
    await expect(
      createMissingItemTask({ orgId: ORG_ID, athleteId: ATH_ID, dealId: DEAL_ID, title: "Upload ID" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws NotFoundError when deal does not belong to org+athlete", async () => {
    mockDbDealFirst.mockResolvedValue(null);
    await expect(
      createMissingItemTask({ orgId: ORG_ID, athleteId: ATH_ID, dealId: MISSING_ID, title: "Upload ID" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("creates task and emits portal.task.created audit event", async () => {
    mockDbDealFirst.mockResolvedValue({ id: DEAL_ID, athleteId: ATH_ID });
    mockInsertPortalTask.mockResolvedValue(makeTask());

    await createMissingItemTask({ orgId: ORG_ID, athleteId: ATH_ID, dealId: DEAL_ID, title: "Upload ID" });

    expect(mockCreateAuditEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "portal.task.created" }),
    );
  });
});

// ─── listAthleteTasks ─────────────────────────────────────────────────────────

describe("listAthleteTasks", () => {
  it("uses requireAthletePortalContext for ownership-linked access", async () => {
    mockFindPortalTasksByAthlete.mockResolvedValue([]);
    await listAthleteTasks(ORG_ID);
    expect(mockRequireAthletePortalContext).toHaveBeenCalledWith(ORG_ID);
  });

  it("queries only the athlete linked to the portal context", async () => {
    mockFindPortalTasksByAthlete.mockResolvedValue([makeTask()]);
    await listAthleteTasks(ORG_ID);
    expect(mockFindPortalTasksByAthlete).toHaveBeenCalledWith(ATH_ID, ORG_ID);
  });
});

// ─── submitMissingItemEvidence ────────────────────────────────────────────────

const OTHER_DEAL = "00000000-0000-0000-0000-000000000099";

const evidenceInput = (overrides = {}) => ({
  taskId: TASK_ID,
  dealId: DEAL_ID,
  filename: "id.pdf",
  mimeType: "application/pdf",
  sizeBytes: 1024,
  ...overrides,
});

describe("submitMissingItemEvidence", () => {
  it("throws ForbiddenError when task athleteId does not match portal context", async () => {
    mockFindPortalTask.mockResolvedValue(makeTask({ athleteId: OTHER_ATH }));
    await expect(submitMissingItemEvidence(ORG_ID, evidenceInput())).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws ForbiddenError when task dealId does not match the submitted dealId", async () => {
    // Task is for DEAL_ID but caller passes OTHER_DEAL — should be rejected.
    mockFindPortalTask.mockResolvedValue(makeTask({ dealId: DEAL_ID }));
    await expect(
      submitMissingItemEvidence(ORG_ID, evidenceInput({ dealId: OTHER_DEAL })),
    ).rejects.toBeInstanceOf(ForbiddenError);
    // Document must not be created for the wrong deal.
    expect(mockDbDocumentCreate).not.toHaveBeenCalled();
  });

  it("throws NotFoundError when task does not exist", async () => {
    mockFindPortalTask.mockResolvedValue(null);
    await expect(
      submitMissingItemEvidence(ORG_ID, evidenceInput({ taskId: MISSING_ID })),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("throws ValidationError for COMPLETE task", async () => {
    mockFindPortalTask.mockResolvedValue(makeTask({ status: "COMPLETE" }));
    await expect(submitMissingItemEvidence(ORG_ID, evidenceInput())).rejects.toBeInstanceOf(ValidationError);
  });

  it("creates document record with portalTaskId and submittedByAthleteUserId set", async () => {
    mockFindPortalTask.mockResolvedValue(makeTask());
    mockBuildStorageKey.mockReturnValue(`orgs/${ORG_ID}/athletes/${ATH_ID}/id.pdf`);
    mockGenerateUploadUrl.mockResolvedValue({ uploadUrl: "https://s3.example.com/upload", expiresAt: new Date() });
    mockDbDocumentCreate.mockResolvedValue({ id: MISSING_ID });

    await submitMissingItemEvidence(ORG_ID, evidenceInput());

    expect(mockDbDocumentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          portalTaskId: TASK_ID,
          submittedByAthleteUserId: ATH_USER,
          athleteId: ATH_ID,
          dealId: DEAL_ID,
        }),
      }),
    );
  });

  it("emits portal.evidence.submitted audit event and EVIDENCE_SUBMITTED timeline event", async () => {
    mockFindPortalTask.mockResolvedValue(makeTask());
    mockBuildStorageKey.mockReturnValue(`orgs/${ORG_ID}/athletes/${ATH_ID}/id.pdf`);
    mockGenerateUploadUrl.mockResolvedValue({ uploadUrl: "https://s3.example.com/upload", expiresAt: new Date() });
    mockDbDocumentCreate.mockResolvedValue({ id: MISSING_ID });

    await submitMissingItemEvidence(ORG_ID, evidenceInput());

    expect(mockCreateAuditEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "portal.evidence.submitted" }),
    );
    expect(mockCreateTimelineEvent).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "EVIDENCE_SUBMITTED" }),
    );
  });
});

// ─── approveAthleteAction ─────────────────────────────────────────────────────

describe("approveAthleteAction", () => {
  it("throws ForbiddenError when task does not belong to athlete", async () => {
    mockFindPortalTask.mockResolvedValue(makeTask({ athleteId: OTHER_ATH, type: "APPROVAL_REQUIRED" }));
    await expect(approveAthleteAction(ORG_ID, TASK_ID, DEAL_ID)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws ValidationError when task is not APPROVAL_REQUIRED", async () => {
    mockFindPortalTask.mockResolvedValue(makeTask({ type: "MISSING_EVIDENCE" }));
    await expect(approveAthleteAction(ORG_ID, TASK_ID, DEAL_ID)).rejects.toBeInstanceOf(ValidationError);
  });

  it("throws ValidationError when task is already COMPLETE", async () => {
    mockFindPortalTask.mockResolvedValue(makeTask({ type: "APPROVAL_REQUIRED", status: "COMPLETE" }));
    await expect(approveAthleteAction(ORG_ID, TASK_ID, DEAL_ID)).rejects.toBeInstanceOf(ValidationError);
  });

  it("marks task complete and emits portal.action.approved + ACTION_APPROVED timeline", async () => {
    mockFindPortalTask.mockResolvedValue(makeTask({ type: "APPROVAL_REQUIRED" }));
    mockUpdateComplete.mockResolvedValue(makeTask({ type: "APPROVAL_REQUIRED", status: "COMPLETE" }));

    await approveAthleteAction(ORG_ID, TASK_ID, DEAL_ID);

    expect(mockCreateAuditEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "portal.action.approved" }),
    );
    expect(mockCreateTimelineEvent).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "ACTION_APPROVED" }),
    );
  });
});

// ─── rejectAthleteSubmission ──────────────────────────────────────────────────

describe("rejectAthleteSubmission", () => {
  it("requires portal:task:review permission", async () => {
    mockRequireOrgAccess.mockRejectedValue(new ForbiddenError("Forbidden"));
    await expect(
      rejectAthleteSubmission(ORG_ID, TASK_ID, DEAL_ID, "Unreadable"),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws NotFoundError when task does not exist", async () => {
    mockRequireOrgAccess.mockResolvedValue({ user: { userId: USER_ID }, orgId: ORG_ID, role: "REVIEWER" });
    mockFindPortalTask.mockResolvedValue(null);
    await expect(
      rejectAthleteSubmission(ORG_ID, MISSING_ID, DEAL_ID, "Reason"),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("emits portal.evidence.rejected audit event and SUBMISSION_REJECTED timeline", async () => {
    mockRequireOrgAccess.mockResolvedValue({ user: { userId: USER_ID }, orgId: ORG_ID, role: "REVIEWER" });
    mockFindPortalTask.mockResolvedValue(makeTask());
    mockUpdateRejected.mockResolvedValue(makeTask({ status: "REJECTED", rejectionReason: "Not legible" }));

    await rejectAthleteSubmission(ORG_ID, TASK_ID, DEAL_ID, "Not legible");

    expect(mockCreateAuditEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "portal.evidence.rejected" }),
    );
    expect(mockCreateTimelineEvent).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "SUBMISSION_REJECTED" }),
    );
  });
});

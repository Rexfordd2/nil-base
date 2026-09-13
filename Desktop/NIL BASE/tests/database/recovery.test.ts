import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/database";
import { ForbiddenError } from "@/lib/errors";
import { requireOrgMembership } from "@/lib/auth/require-org-membership";
import type { ResolvedOrgContext } from "@/lib/auth/types";
import { JOB_NAMES } from "@/lib/jobs/job-names";
import {
  dispatchDueOutboxEvents,
  OUTBOX_EVENT_KEYS,
  OUTBOX_STATUSES,
  retryFailedOutboxEvent,
} from "@/lib/jobs/outbox";
import { WORKER_CLAIM_JOBS, WORKER_CLAIM_STATUSES } from "@/lib/jobs/worker-claim";
import { createDeal } from "@/modules/deals/service";
import {
  acceptVerifiedClerkWebhook,
  recoverClerkWebhookReceipts,
  reconcileMembershipsFromAuthoritativeSnapshot,
  retryClerkWebhookReceipt,
  CLERK_RECEIPT_STATUSES,
} from "@/modules/clerk-webhooks";
import { handleDocumentExtract } from "@/worker/handlers/document-extract";
import { handlePacketAiSummary } from "@/worker/handlers/packet-ai-summary";

const session = vi.hoisted(() => ({
  context: null as ResolvedOrgContext | null,
  user: null as ResolvedOrgContext["user"] | null,
  failAudit: false,
}));

vi.mock("@/lib/auth", () => ({
  requireOrgMembership: vi.fn(async (orgId: string) => {
    if (!session.context || orgId !== session.context.orgId) {
      throw new ForbiddenError("You are not a member of this organization.");
    }
    return session.context;
  }),
  requireOrgAccess: vi.fn(async (orgId: string) => {
    if (!session.context || orgId !== session.context.orgId) {
      throw new ForbiddenError("You are not a member of this organization.");
    }
    return session.context;
  }),
}));

vi.mock("@/lib/auth/get-current-user", () => ({
  getCurrentUser: vi.fn(async () => session.user),
}));

vi.mock("@/lib/storage", () => ({
  generateDownloadUrl: vi.fn(async () => "https://example.test/doc.txt"),
  generateUploadUrl: vi.fn(async () => ({
    uploadUrl: "https://example.test/upload",
    expiresAt: new Date(Date.now() + 60_000),
  })),
  buildStorageKey: vi.fn(
    (input: { orgId: string; entityType: string; entityId: string; filename: string }) =>
      `orgs/${input.orgId}/${input.entityType}/${input.entityId}/${input.filename}`,
  ),
}));

vi.mock("@/modules/ai-assist/service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/ai-assist/service")>();
  return {
    ...actual,
    buildAiContextForDeal: vi.fn(async (org: string, deal: string) => ({
      orgId: org,
      dealId: deal,
      athleteName: "Recovery Athlete",
      athleteSport: "Football",
      athleteEligibilityStatus: "ACTIVE",
      dealTitle: "Recovery synthetic deal",
      dealCategory: "ENDORSEMENT",
      counterpartyName: null,
      compensationValue: null,
      compensationStructure: null,
      startDate: null,
      endDate: null,
      openIssueCount: 0,
      documentCount: 1,
      deliverableCount: 0,
    })),
    buildAiContextForPacket: vi.fn(async (org: string, packetId: string) => ({
      orgId: org,
      packetId,
      dealId,
      athleteName: "Recovery Athlete",
      dealTitle: "Recovery synthetic deal",
      dealCategory: "ENDORSEMENT",
      openIssueCount: 0,
      resolvedIssueCount: 0,
      documentCount: 1,
      summaryJson: { title: "Recovery packet" },
    })),
    extractDocumentTerms: vi.fn(async () => ({
      success: true,
      keyTerms: [{ label: "Fee", content: "5000", sourceSnippet: { text: "Fee 5000" } }],
      clauses: [],
      redFlags: [],
      modelId: "recovery-test",
      latencyMs: 1,
    })),
    extractDocumentClauses: vi.fn(async () => ({
      success: true,
      keyTerms: [],
      clauses: [],
      redFlags: [],
      modelId: "recovery-test",
      latencyMs: 1,
    })),
    draftPacketSummary: vi.fn(async () => ({
      success: true,
      narrativeSummary: "Synthetic packet summary",
      followUpQuestions: [],
      sourceSnippets: [{ text: "source" }],
      modelId: "recovery-test",
      latencyMs: 1,
    })),
    suggestIncompleteSubmissionQuestions: vi.fn(async () => ({
      success: true,
      narrativeSummary: null,
      followUpQuestions: [],
      sourceSnippets: [],
      modelId: "recovery-test",
      latencyMs: 1,
    })),
  };
});

vi.mock("@/lib/database", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/database")>();
  const extended = actual.db.$extends({
    query: {
      auditEvent: {
        async create({ args, query }) {
          if (session.failAudit) throw new Error("induced audit failure");
          return query(args);
        },
      },
    },
  });
  return { ...actual, db: extended };
});

const orgId = randomUUID();
const otherOrgId = randomUUID();
const userId = randomUUID();
const otherUserId = randomUUID();
const athleteId = randomUUID();
let dealId = "";
const clerkOrgId = `org_recovery_${orgId.slice(0, 8)}`;
const clerkUserId = `user_recovery_${userId.slice(0, 8)}`;
const otherClerkUserId = `user_recovery_${otherUserId.slice(0, 8)}`;

const context: ResolvedOrgContext = {
  orgId,
  role: "OWNER",
  user: {
    userId,
    clerkUserId,
    email: "recovery-owner@example.org",
    name: "Recovery owner",
    activeOrganizationId: orgId,
  },
};

async function cleanup() {
  await db.workerJobClaim.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.membershipRevocation.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.outboxEvent.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.auditEvent.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.aiSuggestion.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.aiRun.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.document.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.packet.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.deal.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.athlete.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.organizationMembership.deleteMany({
    where: { organizationId: { in: [orgId, otherOrgId] } },
  });
  await db.clerkWebhookReceipt.deleteMany({
    where: { svixId: { startsWith: "recovery-test-" } },
  });
  await db.user.deleteMany({ where: { id: { in: [userId, otherUserId] } } });
  await db.organization.deleteMany({ where: { id: { in: [orgId, otherOrgId] } } });
}

beforeAll(async () => {
  await cleanup().catch(() => undefined);
  await db.organization.createMany({
    data: [
      { id: orgId, clerkOrgId, name: "Recovery org A", type: "OPERATOR" },
      { id: otherOrgId, clerkOrgId: `${clerkOrgId}_b`, name: "Recovery org B", type: "OPERATOR" },
    ],
  });
  await db.user.create({
    data: { id: userId, clerkUserId, email: context.user.email, name: context.user.name },
  });
  await db.user.create({
    data: {
      id: otherUserId,
      clerkUserId: otherClerkUserId,
      email: "recovery-advisor@example.org",
      name: "Recovery advisor",
    },
  });
  await db.organizationMembership.create({
    data: { organizationId: orgId, userId, role: "OWNER" },
  });
  await db.athlete.create({
    data: {
      id: athleteId,
      organizationId: orgId,
      firstName: "Recovery",
      lastName: "Athlete",
      sport: "Football",
      eligibilityStatus: "ACTIVE",
      createdById: userId,
      dateOfBirth: new Date("1998-01-01"),
    },
  });
  const deal = await db.deal.create({
    data: {
      organizationId: orgId,
      athleteId,
      title: "Recovery synthetic deal",
      category: "ENDORSEMENT",
      status: "DRAFT",
      createdById: userId,
    },
  });
  dealId = deal.id;
  session.context = context;
  session.user = context.user;
  global.fetch = vi.fn(async () => ({
    ok: true,
    headers: { get: () => "12" },
    arrayBuffer: async () => new TextEncoder().encode("contract text").buffer,
  })) as unknown as typeof fetch;
});

beforeEach(() => {
  session.context = context;
  session.user = context.user;
  session.failAudit = false;
});

afterAll(async () => {
  await cleanup();
  await db.$disconnect();
});

describe("Concurrent worker claim and crash recovery", () => {
  it("lets only one dispatcher mark a row DISPATCHED when two workers race", async () => {
    const document = await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "race-dispatch.txt",
        mimeType: "text/plain",
        sizeBytes: 8,
        storageKey: `orgs/${orgId}/deals/${dealId}/race-dispatch.txt`,
        uploadedById: userId,
      },
    });
    await db.outboxEvent.create({
      data: {
        organizationId: orgId,
        eventKey: OUTBOX_EVENT_KEYS.documentExtract(document.id),
        jobName: JOB_NAMES.DOCUMENT_EXTRACT,
        payload: { documentId: document.id, dealId, orgId },
        status: OUTBOX_STATUSES.PENDING,
        attempts: 0,
        maxAttempts: 8,
        availableAt: new Date(),
      },
    });

    let enqueues = 0;
    const enqueue = async () => {
      enqueues += 1;
      return `job-${enqueues}`;
    };
    const [first, second] = await Promise.all([
      dispatchDueOutboxEvents({ enqueue }),
      dispatchDueOutboxEvents({ enqueue }),
    ]);
    expect(first.dispatched + second.dispatched).toBe(1);
    expect(enqueues).toBe(1);
    const row = await db.outboxEvent.findUnique({
      where: {
        organizationId_eventKey: {
          organizationId: orgId,
          eventKey: OUTBOX_EVENT_KEYS.documentExtract(document.id),
        },
      },
    });
    expect(row?.status).toBe(OUTBOX_STATUSES.DISPATCHED);
  });

  it("recovers a crash after enqueue before the outbox row is marked DISPATCHED", async () => {
    const document = await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "crash-before-ack.txt",
        mimeType: "text/plain",
        sizeBytes: 8,
        storageKey: `orgs/${orgId}/deals/${dealId}/crash-before-ack.txt`,
        uploadedById: userId,
      },
    });
    const queued = await db.outboxEvent.create({
      data: {
        organizationId: orgId,
        eventKey: OUTBOX_EVENT_KEYS.documentExtract(document.id),
        jobName: JOB_NAMES.DOCUMENT_EXTRACT,
        payload: { documentId: document.id, dealId, orgId },
        status: OUTBOX_STATUSES.DISPATCHING,
        attempts: 1,
        maxAttempts: 8,
        availableAt: new Date(),
        leasedUntil: new Date(Date.now() - 60_000),
      },
    });
    const recovered = await dispatchDueOutboxEvents({
      enqueue: async () => "recovered-job",
    });
    expect(recovered.dispatched).toBeGreaterThanOrEqual(1);
    const after = await db.outboxEvent.findUnique({ where: { id: queued.id } });
    expect(after?.status).toBe(OUTBOX_STATUSES.DISPATCHED);
  });

  it("lets only one of two concurrent extract workers persist results", async () => {
    const document = await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "concurrent-extract.txt",
        mimeType: "text/plain",
        sizeBytes: 12,
        storageKey: `orgs/${orgId}/deals/${dealId}/concurrent-extract.txt`,
        uploadedById: userId,
      },
    });
    const job = { data: { documentId: document.id, dealId, orgId } };
    await Promise.all([handleDocumentExtract(job), handleDocumentExtract(job)]);

    const runs = await db.aiRun.count({
      where: { organizationId: orgId, documentId: document.id },
    });
    expect(runs).toBe(1);
    const completed = await db.auditEvent.count({
      where: { organizationId: orgId, entityId: document.id, action: "ai.extraction.completed" },
    });
    expect(completed).toBe(1);
    const claim = await db.workerJobClaim.findUnique({
      where: {
        organizationId_jobName_entityId: {
          organizationId: orgId,
          jobName: WORKER_CLAIM_JOBS.DOCUMENT_EXTRACT,
          entityId: document.id,
        },
      },
    });
    expect(claim?.status).toBe(WORKER_CLAIM_STATUSES.COMPLETED);
    const after = await db.document.findFirst({ where: { id: document.id, organizationId: orgId } });
    expect(after?.extractionStatus).toBe("DONE");
  });

  it("recovers an expired claim after a crash mid-work without duplicate runs", async () => {
    const document = await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "expired-claim.txt",
        mimeType: "text/plain",
        sizeBytes: 12,
        storageKey: `orgs/${orgId}/deals/${dealId}/expired-claim.txt`,
        uploadedById: userId,
      },
    });
    await db.workerJobClaim.create({
      data: {
        organizationId: orgId,
        jobName: WORKER_CLAIM_JOBS.DOCUMENT_EXTRACT,
        entityId: document.id,
        status: WORKER_CLAIM_STATUSES.CLAIMED,
        attempts: 1,
        leasedUntil: new Date(Date.now() - 60_000),
      },
    });
    await handleDocumentExtract({ data: { documentId: document.id, dealId, orgId } });
    const runs = await db.aiRun.count({
      where: { organizationId: orgId, documentId: document.id },
    });
    expect(runs).toBe(1);
  });

  it("acknowledges a persisted effect after a crash before claim completion", async () => {
    const document = await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "persisted-before-ack.txt",
        mimeType: "text/plain",
        sizeBytes: 12,
        storageKey: `orgs/${orgId}/deals/${dealId}/persisted-before-ack.txt`,
        extractionStatus: "DONE",
        uploadedById: userId,
      },
    });
    await db.aiRun.create({
      data: {
        organizationId: orgId,
        documentId: document.id,
        dealId,
        jobType: "DOCUMENT_EXTRACTION",
        status: "COMPLETED",
      },
    });
    await db.workerJobClaim.create({
      data: {
        organizationId: orgId,
        jobName: WORKER_CLAIM_JOBS.DOCUMENT_EXTRACT,
        entityId: document.id,
        status: WORKER_CLAIM_STATUSES.CLAIMED,
        attempts: 1,
        leasedUntil: new Date(Date.now() - 60_000),
      },
    });
    await handleDocumentExtract({ data: { documentId: document.id, dealId, orgId } });
    const runs = await db.aiRun.count({
      where: { organizationId: orgId, documentId: document.id },
    });
    expect(runs).toBe(1);
    const claim = await db.workerJobClaim.findUnique({
      where: {
        organizationId_jobName_entityId: {
          organizationId: orgId,
          jobName: WORKER_CLAIM_JOBS.DOCUMENT_EXTRACT,
          entityId: document.id,
        },
      },
    });
    expect(claim?.status).toBe(WORKER_CLAIM_STATUSES.COMPLETED);
    const completed = await db.auditEvent.count({
      where: { organizationId: orgId, entityId: document.id, action: "ai.extraction.completed" },
    });
    expect(completed).toBe(1);
  });

  it("does not auto-dispatch exhausted FAILED rows until an operator retry", async () => {
    const document = await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "exhausted.txt",
        mimeType: "text/plain",
        sizeBytes: 8,
        storageKey: `orgs/${orgId}/deals/${dealId}/exhausted.txt`,
        uploadedById: userId,
      },
    });
    const eventKey = OUTBOX_EVENT_KEYS.documentExtract(document.id);
    await db.outboxEvent.create({
      data: {
        organizationId: orgId,
        eventKey,
        jobName: JOB_NAMES.DOCUMENT_EXTRACT,
        payload: { documentId: document.id, dealId, orgId },
        status: OUTBOX_STATUSES.FAILED,
        attempts: 8,
        maxAttempts: 8,
        availableAt: new Date(),
        lastError: "boss down",
      },
    });
    const skipped = await dispatchDueOutboxEvents({ enqueue: async () => "should-not-run" });
    expect(skipped.claimed).toBe(0);
    expect(await retryFailedOutboxEvent({ organizationId: orgId, eventKey })).toBe(true);
    const retried = await dispatchDueOutboxEvents({ enqueue: async () => "operator-retry" });
    expect(retried.dispatched).toBe(1);
  });

  it("completes a packet summary claim without duplicate suggestions on replay", async () => {
    const packet = await db.packet.create({
      data: {
        organizationId: orgId,
        dealId,
        version: 1,
        generatedById: userId,
        summaryJson: { title: "Recovery packet" },
        evidenceChecklistJson: { items: [] },
        manifestJson: { documents: [] },
        includedDocumentIds: [],
      },
    });
    const job = { data: { packetId: packet.id, dealId, orgId } };
    await Promise.all([handlePacketAiSummary(job), handlePacketAiSummary(job)]);
    const runs = await db.aiRun.count({
      where: { organizationId: orgId, packetId: packet.id, jobType: "PACKET_SUMMARY" },
    });
    expect(runs).toBe(1);
    const refreshed = await db.packet.findFirst({ where: { id: packet.id, organizationId: orgId } });
    expect(refreshed?.summaryAiGenerated).toBe(true);
    const summaries = await db.auditEvent.count({
      where: { organizationId: orgId, entityId: packet.id, action: "ai.summary.completed" },
    });
    expect(summaries).toBe(1);
  });
});

describe("Clerk restart recovery and revocation path", () => {
  function membershipData(role = "ADVISOR") {
    return {
      role,
      organization: { id: clerkOrgId },
      public_user_data: { user_id: otherClerkUserId },
    };
  }

  it("acknowledges a duplicate svix id without a second membership write", async () => {
    const event = {
      type: "organizationMembership.created" as const,
      data: membershipData("ADVISOR"),
    };
    const first = await acceptVerifiedClerkWebhook({
      svixId: "recovery-test-duplicate-svix",
      svixTimestamp: String(Math.floor(Date.now() / 1000)),
      event,
    });
    expect(first.ok).toBe(true);
    const second = await acceptVerifiedClerkWebhook({
      svixId: "recovery-test-duplicate-svix",
      svixTimestamp: String(Math.floor(Date.now() / 1000)),
      event,
    });
    expect(second.outcome).toBe("duplicate");
    expect(second.httpStatus).toBe(200);
    const memberships = await db.organizationMembership.count({
      where: { organizationId: orgId, userId: otherUserId },
    });
    expect(memberships).toBe(1);
  });

  it("resumes a durably accepted RECEIVED receipt after restart", async () => {
    await db.clerkWebhookReceipt.create({
      data: {
        svixId: "recovery-test-restart-received",
        eventType: "organizationMembership.created",
        svixTimestamp: new Date(),
        payload: { type: "organizationMembership.created", data: membershipData() },
        status: CLERK_RECEIPT_STATUSES.RECEIVED,
        attempts: 0,
        maxAttempts: 8,
      },
    });
    const recovered = await recoverClerkWebhookReceipts();
    expect(recovered.recovered).toBeGreaterThanOrEqual(1);
    const membership = await db.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: otherUserId } },
    });
    expect(membership?.role).toBe("ADVISOR");
  });

  it("does not restore a revoked membership from an older created event after reconciliation", async () => {
    await db.organizationMembership.upsert({
      where: { organizationId_userId: { organizationId: orgId, userId: otherUserId } },
      create: { organizationId: orgId, userId: otherUserId, role: "VIEWER" },
      update: { role: "VIEWER" },
    });
    const result = await reconcileMembershipsFromAuthoritativeSnapshot(
      [{ clerkOrgId, clerkUserId, role: "OWNER" }],
      { clerkOrgId },
    );
    expect(result.revoked).toBeGreaterThanOrEqual(1);
    const stale = await acceptVerifiedClerkWebhook({
      svixId: "recovery-test-stale-after-reconcile",
      svixTimestamp: String(Math.floor(Date.now() / 1000) - 120),
      event: { type: "organizationMembership.created", data: membershipData("OWNER") },
    });
    expect(stale.ok).toBe(true);
    const extra = await db.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: otherUserId } },
    });
    expect(extra).toBeNull();
    session.user = {
      userId: otherUserId,
      clerkUserId: otherClerkUserId,
      email: "recovery-advisor@example.org",
      name: "Recovery advisor",
      activeOrganizationId: orgId,
    };
    await expect(requireOrgMembership(orgId)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("leaves exhausted receipts alone until an operator retry", async () => {
    await db.clerkWebhookReceipt.create({
      data: {
        svixId: "recovery-test-exhausted",
        eventType: "organizationMembership.updated",
        svixTimestamp: new Date(),
        payload: { type: "organizationMembership.updated", data: membershipData("REVIEWER") },
        status: CLERK_RECEIPT_STATUSES.EXHAUSTED,
        attempts: 8,
        maxAttempts: 8,
        lastError: "dependency missing",
      },
    });
    await recoverClerkWebhookReceipts();
    const exhausted = await db.clerkWebhookReceipt.findUnique({
      where: { svixId: "recovery-test-exhausted" },
    });
    expect(exhausted?.status).toBe(CLERK_RECEIPT_STATUSES.EXHAUSTED);
    expect(exhausted?.attempts).toBe(8);
    expect(await retryClerkWebhookReceipt("recovery-test-exhausted")).toBe(true);
    const retried = await db.clerkWebhookReceipt.findUnique({
      where: { svixId: "recovery-test-exhausted" },
    });
    expect(retried?.status).toBe(CLERK_RECEIPT_STATUSES.RECEIVED);
    expect(retried?.attempts).toBe(0);
  });
});

describe("Transactional audit rollback for alumni handoff mutations", () => {
  it("rolls back createDeal when the required audit insert is induced to fail", async () => {
    const before = await db.deal.count({ where: { organizationId: orgId } });
    session.failAudit = true;
    await expect(
      createDeal({
        orgId,
        athleteId,
        title: "Should roll back",
        category: "ENDORSEMENT",
        counterpartyName: "Brand",
        sourceTag: "MANUAL",
      }),
    ).rejects.toThrow("induced audit failure");
    session.failAudit = false;
    const after = await db.deal.count({ where: { organizationId: orgId } });
    expect(after).toBe(before);
  });
});

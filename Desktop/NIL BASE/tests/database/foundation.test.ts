import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/database";
import { ForbiddenError } from "@/lib/errors";
import { requireOrgMembership } from "@/lib/auth/require-org-membership";
import type { ResolvedOrgContext } from "@/lib/auth/types";
import { JOB_NAMES } from "@/lib/jobs/job-names";
import { dispatchDueOutboxEvents, OUTBOX_EVENT_KEYS, OUTBOX_STATUSES } from "@/lib/jobs/outbox";
import { SYSTEM_ACTORS, writeStrictAudit } from "@/modules/audit/transactional";
import {
  acceptVerifiedClerkWebhook,
  recoverClerkWebhookReceipts,
  reconcileMembershipsFromAuthoritativeSnapshot,
  CLERK_RECEIPT_STATUSES,
} from "@/modules/clerk-webhooks";
import { abandonPendingUpload, confirmUpload, requestUploadUrl } from "@/modules/deal-documents/service";
import { transitionDealStatus } from "@/modules/deals/service";
import { generatePacket } from "@/modules/packet-builder/service";
import { handleDocumentExtract } from "@/worker/handlers/document-extract";

const session = vi.hoisted(() => ({
  context: null as ResolvedOrgContext | null,
  user: null as ResolvedOrgContext["user"] | null,
  failAudit: false,
  failOutbox: false,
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
  generateUploadUrl: vi.fn(async () => ({
    uploadUrl: "https://example.test/upload",
    expiresAt: new Date(Date.now() + 60_000),
  })),
  generateDownloadUrl: vi.fn(),
  buildStorageKey: vi.fn(
    (input: { orgId: string; entityType: string; entityId: string; filename: string }) =>
      `orgs/${input.orgId}/${input.entityType}/${input.entityId}/${input.filename}`,
  ),
}));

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
      outboxEvent: {
        async create({ args, query }) {
          if (session.failOutbox) throw new Error("induced outbox failure");
          return query(args);
        },
      },
    },
  });
  return { ...actual, db: extended };
});

vi.mock("@/lib/jobs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/jobs")>();
  return { ...actual, scheduleOutboxDispatch: vi.fn() };
});

const orgId = randomUUID();
const otherOrgId = randomUUID();
const userId = randomUUID();
const otherUserId = randomUUID();
const athleteId = randomUUID();
let dealId = "";
const clerkOrgId = `org_foundation_${orgId.slice(0, 8)}`;
const clerkUserId = `user_foundation_${userId.slice(0, 8)}`;
const otherClerkUserId = `user_foundation_${otherUserId.slice(0, 8)}`;

const context: ResolvedOrgContext = {
  orgId,
  role: "OWNER",
  user: {
    userId,
    clerkUserId,
    email: "foundation-owner@example.org",
    name: "Foundation owner",
    activeOrganizationId: orgId,
  },
};

async function cleanup() {
  await db.workerJobClaim.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.membershipRevocation.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.outboxEvent.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.auditEvent.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.timelineEvent.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.notification.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.dealMetricEvent.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.dealRevision.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.document.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.packet.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.deal.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.athlete.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } });
  await db.organizationMembership.deleteMany({
    where: { organizationId: { in: [orgId, otherOrgId] } },
  });
  await db.clerkWebhookReceipt.deleteMany({
    where: { svixId: { startsWith: "foundation-test-" } },
  });
  await db.user.deleteMany({ where: { id: { in: [userId, otherUserId] } } });
  await db.organization.deleteMany({ where: { id: { in: [orgId, otherOrgId] } } });
}

beforeAll(async () => {
  await cleanup().catch(() => undefined);
  await db.organization.createMany({
    data: [
      { id: orgId, clerkOrgId, name: "Foundation org A", type: "OPERATOR" },
      { id: otherOrgId, clerkOrgId: `${clerkOrgId}_b`, name: "Foundation org B", type: "OPERATOR" },
    ],
  });
  await db.user.create({
    data: {
      id: userId,
      clerkUserId,
      email: context.user.email,
      name: context.user.name,
    },
  });
  await db.user.create({
    data: {
      id: otherUserId,
      clerkUserId: otherClerkUserId,
      email: "foundation-advisor@example.org",
      name: "Foundation advisor",
    },
  });
  await db.organizationMembership.create({
    data: { organizationId: orgId, userId, role: "OWNER" },
  });
  await db.athlete.create({
    data: {
      id: athleteId,
      organizationId: orgId,
      firstName: "Synthetic",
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
      title: "Foundation synthetic deal",
      category: "ENDORSEMENT",
      status: "DRAFT",
      createdById: userId,
    },
  });
  dealId = deal.id;
  session.context = context;
  session.user = context.user;
});

beforeEach(() => {
  session.context = context;
  session.user = context.user;
  session.failAudit = false;
  session.failOutbox = false;
});

afterAll(async () => {
  await cleanup();
  await db.$disconnect();
});

describe("Foundation audit reliability with real PostgreSQL", () => {
  it("writes a human audit actor as a real internal user UUID", async () => {
    await transitionDealStatus(orgId, dealId, "REVIEW");
    const event = await db.auditEvent.findFirst({
      where: { organizationId: orgId, action: "deal.status.changed", entityId: dealId },
      orderBy: { createdAt: "desc" },
    });
    expect(event?.actorUserId).toBe(userId);
    expect((event?.metadata as { actorKind?: string } | null)?.actorKind).toBe("human");
    const deal = await db.deal.findFirst({ where: { id: dealId, organizationId: orgId } });
    expect(deal?.status).toBe("REVIEW");
  });

  it("writes a system audit actor with a null user FK", async () => {
    const document = await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "system-audit.txt",
        mimeType: "text/plain",
        sizeBytes: 12,
        storageKey: `orgs/${orgId}/deals/${dealId}/system-audit.txt`,
        uploadedById: userId,
      },
    });
    await writeStrictAudit({
      orgId,
      actor: { kind: "system", name: SYSTEM_ACTORS.DOCUMENT_EXTRACT_WORKER },
      entityType: "Document",
      entityId: document.id,
      action: "ai.extraction.started",
    });
    const event = await db.auditEvent.findFirst({
      where: { organizationId: orgId, entityId: document.id, action: "ai.extraction.started" },
    });
    expect(event?.actorUserId).toBeNull();
    expect((event?.metadata as { systemActor?: string } | null)?.systemActor).toBe(
      SYSTEM_ACTORS.DOCUMENT_EXTRACT_WORKER,
    );
  });

  it("rolls back requestUploadUrl when audit insert is induced to fail", async () => {
    session.failAudit = true;
    const before = await db.document.count({ where: { organizationId: orgId } });
    await expect(
      requestUploadUrl({
        orgId,
        filename: "contract.txt",
        mimeType: "text/plain",
        sizeBytes: 24,
        uploadedByUserId: userId,
        dealId,
        athleteId,
      }),
    ).rejects.toThrow("induced audit failure");
    session.failAudit = false;
    const after = await db.document.count({ where: { organizationId: orgId } });
    expect(after).toBe(before);
  });

  it("abandons one pending upload, ignores a repeat, and refuses another user's cleanup", async () => {
    const uploaded = await requestUploadUrl({
      orgId,
      filename: "outage-note.txt",
      mimeType: "text/plain",
      sizeBytes: 18,
      uploadedByUserId: userId,
      dealId,
      athleteId,
    });
    const statusBefore = (await db.deal.findFirst({ where: { id: dealId, organizationId: orgId } }))?.status;
    await abandonPendingUpload(uploaded.documentId, orgId);
    await abandonPendingUpload(uploaded.documentId, orgId);
    expect(await db.document.findFirst({ where: { id: uploaded.documentId, organizationId: orgId } })).toBeNull();
    expect((await db.deal.findFirst({ where: { id: dealId, organizationId: orgId } }))?.status).toBe(statusBefore);
    expect(
      await db.auditEvent.count({
        where: { organizationId: orgId, entityId: uploaded.documentId, action: "document.upload.abandoned" },
      }),
    ).toBe(1);

    const kept = await requestUploadUrl({
      orgId,
      filename: "kept-note.txt",
      mimeType: "text/plain",
      sizeBytes: 12,
      uploadedByUserId: userId,
      dealId,
      athleteId,
    });
    session.context = { ...context, user: { ...context.user, userId: otherUserId } };
    await abandonPendingUpload(kept.documentId, orgId);
    session.context = context;
    expect(
      (await db.document.findFirst({ where: { id: kept.documentId, organizationId: orgId } }))?.extractionStatus,
    ).toBe("PENDING");

    const stale = await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "stale-pending.txt",
        mimeType: "text/plain",
        sizeBytes: 8,
        storageKey: `orgs/${orgId}/deals/${dealId}/stale-pending.txt`,
        extractionStatus: "PENDING",
        uploadedById: userId,
        createdAt: new Date(Date.now() - 20 * 60 * 1000),
      },
    });
    await requestUploadUrl({
      orgId,
      filename: "fresh-note.txt",
      mimeType: "text/plain",
      sizeBytes: 10,
      uploadedByUserId: userId,
      dealId,
      athleteId,
    });
    expect(await db.document.findFirst({ where: { id: stale.id, organizationId: orgId } })).toBeNull();
    expect(
      await db.auditEvent.count({
        where: { organizationId: orgId, entityId: stale.id, action: "document.upload.abandoned" },
      }),
    ).toBe(1);
  });

  it("rolls back transitionDealStatus when audit insert is induced to fail", async () => {
    await db.deal.update({
      where: { id: dealId },
      data: { status: "REVIEW" },
    });
    session.failAudit = true;
    await expect(transitionDealStatus(orgId, dealId, "NEEDS_INFO")).rejects.toThrow(
      "induced audit failure",
    );
    session.failAudit = false;
    const deal = await db.deal.findFirst({ where: { id: dealId, organizationId: orgId } });
    expect(deal?.status).toBe("REVIEW");
  });
});

describe("Foundation durable outbox with real PostgreSQL", () => {
  it("persists document.extract in the same transaction as confirmUpload and recovers an expired lease", async () => {
    const uploaded = await requestUploadUrl({
      orgId,
      filename: "extract-me.txt",
      mimeType: "text/plain",
      sizeBytes: 32,
      uploadedByUserId: userId,
      dealId,
      athleteId,
    });
    await confirmUpload(uploaded.documentId, orgId);
    const queued = await db.outboxEvent.findUnique({
      where: {
        organizationId_eventKey: {
          organizationId: orgId,
          eventKey: OUTBOX_EVENT_KEYS.documentExtract(uploaded.documentId),
        },
      },
    });
    expect(queued?.status).toBe(OUTBOX_STATUSES.PENDING);
    expect(queued?.jobName).toBe(JOB_NAMES.DOCUMENT_EXTRACT);

    await db.outboxEvent.update({
      where: { id: queued!.id },
      data: {
        status: OUTBOX_STATUSES.DISPATCHING,
        leasedUntil: new Date(Date.now() - 60_000),
        attempts: 1,
      },
    });

    const delivered: Array<{ name: string; data: Record<string, unknown> }> = [];
    const recovered = await dispatchDueOutboxEvents({
      enqueue: async (name, data) => {
        delivered.push({ name, data });
        return "synthetic-job";
      },
    });
    expect(recovered.dispatched).toBeGreaterThanOrEqual(1);
    expect(delivered.some((job) => job.name === JOB_NAMES.DOCUMENT_EXTRACT)).toBe(true);

    const after = await db.outboxEvent.findUnique({ where: { id: queued!.id } });
    expect(after?.status).toBe(OUTBOX_STATUSES.DISPATCHED);
  });

  it("does not confirm extraction work when outbox insert is induced to fail", async () => {
    const uploaded = await requestUploadUrl({
      orgId,
      filename: "outbox-fail.txt",
      mimeType: "text/plain",
      sizeBytes: 16,
      uploadedByUserId: userId,
      dealId,
      athleteId,
    });
    session.failOutbox = true;
    await expect(confirmUpload(uploaded.documentId, orgId)).rejects.toThrow("induced outbox failure");
    session.failOutbox = false;
    const doc = await db.document.findFirst({
      where: { id: uploaded.documentId, organizationId: orgId },
    });
    expect(doc?.extractionStatus).toBe("PENDING");
    const outbox = await db.outboxEvent.findUnique({
      where: {
        organizationId_eventKey: {
          organizationId: orgId,
          eventKey: OUTBOX_EVENT_KEYS.documentExtract(uploaded.documentId),
        },
      },
    });
    expect(outbox).toBeNull();
  });

  it("treats duplicate document.extract delivery as safe once extraction is DONE", async () => {
    const document = await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "already-done.txt",
        mimeType: "text/plain",
        sizeBytes: 8,
        storageKey: `orgs/${orgId}/deals/${dealId}/already-done.txt`,
        extractionStatus: "DONE",
        uploadedById: userId,
      },
    });
    await handleDocumentExtract({
      data: { documentId: document.id, dealId, orgId },
    });
    await handleDocumentExtract({
      data: { documentId: document.id, dealId, orgId },
    });
    const completed = await db.auditEvent.count({
      where: {
        organizationId: orgId,
        entityId: document.id,
        action: "ai.extraction.completed",
      },
    });
    expect(completed).toBe(1);
    const started = await db.auditEvent.count({
      where: {
        organizationId: orgId,
        entityId: document.id,
        action: "ai.extraction.started",
      },
    });
    expect(started).toBe(0);
  });

  it("persists packet.ai-summary with packet generation using a unique event key", async () => {
    await db.document.create({
      data: {
        organizationId: orgId,
        dealId,
        athleteId,
        filename: "packet-source.txt",
        mimeType: "text/plain",
        sizeBytes: 20,
        storageKey: `orgs/${orgId}/deals/${dealId}/packet-source.txt`,
        uploadedById: userId,
      },
    });
    const packet = await generatePacket({ orgId, dealId });
    const queued = await db.outboxEvent.findUnique({
      where: {
        organizationId_eventKey: {
          organizationId: orgId,
          eventKey: OUTBOX_EVENT_KEYS.packetAiSummary(packet.id),
        },
      },
    });
    expect(queued?.jobName).toBe(JOB_NAMES.PACKET_AI_SUMMARY);
    expect(queued?.status).toBe(OUTBOX_STATUSES.PENDING);
  });
});

describe("Foundation Clerk webhook receipts with real PostgreSQL", () => {
  function membershipData(role = "ADVISOR") {
    return {
      role,
      organization: { id: clerkOrgId },
      public_user_data: { user_id: otherClerkUserId },
    };
  }

  it("retries delayed membership events until the local user exists, then recovers", async () => {
    await db.user.delete({ where: { id: otherUserId } });
    const delayed = await acceptVerifiedClerkWebhook({
      svixId: "foundation-test-delayed",
      svixTimestamp: String(Math.floor(Date.now() / 1000)),
      event: { type: "organizationMembership.created", data: membershipData() },
    });
    expect(delayed.ok).toBe(false);
    expect(delayed.httpStatus).toBe(500);

    await db.user.create({
      data: {
        id: otherUserId,
        clerkUserId: otherClerkUserId,
        email: "foundation-advisor@example.org",
        name: "Foundation advisor",
      },
    });
    const recovered = await recoverClerkWebhookReceipts();
    expect(recovered.recovered).toBeGreaterThanOrEqual(1);
    const membership = await db.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: otherUserId } },
    });
    expect(membership?.role).toBe("ADVISOR");
  });

  it("ignores an out-of-order create after a later delete was processed", async () => {
    const later = Math.floor(Date.now() / 1000) + 30;
    await acceptVerifiedClerkWebhook({
      svixId: "foundation-test-delete-later",
      svixTimestamp: String(later),
      event: { type: "organizationMembership.deleted", data: membershipData() },
    });
    const stale = await acceptVerifiedClerkWebhook({
      svixId: "foundation-test-create-earlier",
      svixTimestamp: String(later - 60),
      event: { type: "organizationMembership.created", data: membershipData("OWNER") },
    });
    expect(stale.ok).toBe(true);
    const membership = await db.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: otherUserId } },
    });
    expect(membership).toBeNull();
  });

  it("recovers interrupted processing from an expired lease", async () => {
    await db.clerkWebhookReceipt.create({
      data: {
        svixId: "foundation-test-interrupted",
        eventType: "organizationMembership.updated",
        svixTimestamp: new Date(Date.now() + 120_000),
        payload: {
          type: "organizationMembership.updated",
          data: membershipData("REVIEWER"),
        },
        status: CLERK_RECEIPT_STATUSES.PROCESSING,
        attempts: 1,
        maxAttempts: 8,
        leasedUntil: new Date(Date.now() - 60_000),
      },
    });
    await db.organizationMembership.upsert({
      where: { organizationId_userId: { organizationId: orgId, userId: otherUserId } },
      create: { organizationId: orgId, userId: otherUserId, role: "VIEWER" },
      update: { role: "VIEWER" },
    });
    const recovered = await recoverClerkWebhookReceipts();
    expect(recovered.recovered).toBeGreaterThanOrEqual(1);
    const membership = await db.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: otherUserId } },
    });
    expect(membership?.role).toBe("REVIEWER");
  });

  it("revokes a local grant so a remaining session cannot use the organization", async () => {
    await db.organizationMembership.upsert({
      where: { organizationId_userId: { organizationId: orgId, userId: otherUserId } },
      create: { organizationId: orgId, userId: otherUserId, role: "VIEWER" },
      update: { role: "VIEWER" },
    });
    session.user = {
      userId: otherUserId,
      clerkUserId: otherClerkUserId,
      email: "foundation-advisor@example.org",
      name: "Foundation advisor",
      activeOrganizationId: orgId,
    };
    await expect(requireOrgMembership(orgId)).resolves.toMatchObject({ role: "VIEWER" });
    await acceptVerifiedClerkWebhook({
      svixId: "foundation-test-revoke",
      svixTimestamp: String(Math.floor(Date.now() / 1000)),
      event: { type: "organizationMembership.deleted", data: membershipData() },
    });
    await expect(requireOrgMembership(orgId)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("reconciles missed events against an authorized membership snapshot", async () => {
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
    const extra = await db.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: otherUserId } },
    });
    expect(extra).toBeNull();
    const owner = await db.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId } },
    });
    expect(owner?.role).toBe("OWNER");
  });
});

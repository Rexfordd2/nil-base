import type { Prisma } from "@prisma/client";
import { db } from "@/lib/database";
import { logger } from "@/lib/observability";
import { enqueueJob } from "./enqueue-job";
import { JOB_NAMES, type JobName } from "./job-names";
import { OUTBOX_LEASE_MS, OUTBOX_MAX_ATTEMPTS, OUTBOX_MAX_BACKOFF_MS } from "./recovery-schedule";

export const OUTBOX_STATUSES = {
  PENDING: "PENDING",
  DISPATCHING: "DISPATCHING",
  DISPATCHED: "DISPATCHED",
  FAILED: "FAILED",
} as const;

export type OutboxStatus = (typeof OUTBOX_STATUSES)[keyof typeof OUTBOX_STATUSES];

export const OUTBOX_EVENT_KEYS = {
  documentExtract: (documentId: string) => `document.extract:${documentId}`,
  packetAiSummary: (packetId: string) => `packet.ai-summary:${packetId}`,
} as const;

const DEFAULT_MAX_ATTEMPTS = OUTBOX_MAX_ATTEMPTS;
const LEASE_MS = OUTBOX_LEASE_MS;
const MAX_BACKOFF_MS = OUTBOX_MAX_BACKOFF_MS;

export type OutboxPayload = {
  documentId?: string;
  packetId?: string;
  dealId: string;
  orgId: string;
};

export async function insertOutboxEvent(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    eventKey: string;
    jobName: JobName;
    payload: OutboxPayload;
    maxAttempts?: number;
  },
): Promise<void> {
  const existing = await tx.outboxEvent.findUnique({
    where: {
      organizationId_eventKey: {
        organizationId: input.organizationId,
        eventKey: input.eventKey,
      },
    },
    select: { id: true, status: true },
  });

  if (!existing) {
    await tx.outboxEvent.create({
      data: {
        organizationId: input.organizationId,
        eventKey: input.eventKey,
        jobName: input.jobName,
        payload: input.payload as Prisma.InputJsonValue,
        status: OUTBOX_STATUSES.PENDING,
        attempts: 0,
        maxAttempts: input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
        availableAt: new Date(),
      },
    });
    return;
  }

  if (existing.status === OUTBOX_STATUSES.FAILED) {
    await tx.outboxEvent.update({
      where: { id: existing.id },
      data: {
        status: OUTBOX_STATUSES.PENDING,
        availableAt: new Date(),
        lastError: null,
        payload: input.payload as Prisma.InputJsonValue,
        jobName: input.jobName,
      },
    });
  }
}

export type OutboxEnqueueFn = (
  name: JobName,
  data: Record<string, unknown>,
) => Promise<string>;

export type DispatchOutboxResult = {
  claimed: number;
  dispatched: number;
  retried: number;
  failed: number;
};

function backoffMs(attempts: number): number {
  return Math.min(1_000 * 2 ** Math.max(attempts - 1, 0), MAX_BACKOFF_MS);
}

function asJobName(value: string): JobName {
  if (value === JOB_NAMES.DOCUMENT_EXTRACT || value === JOB_NAMES.PACKET_AI_SUMMARY) {
    return value;
  }
  throw new Error(`Unsupported outbox job name: ${value}`);
}

function asPayload(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export async function dispatchDueOutboxEvents(options?: {
  now?: Date;
  limit?: number;
  enqueue?: OutboxEnqueueFn;
}): Promise<DispatchOutboxResult> {
  const now = options?.now ?? new Date();
  const limit = options?.limit ?? 20;
  const enqueue = options?.enqueue ?? enqueueJob;
  const result: DispatchOutboxResult = {
    claimed: 0,
    dispatched: 0,
    retried: 0,
    failed: 0,
  };

  const due = await db.outboxEvent.findMany({
    where: {
      OR: [
        { status: OUTBOX_STATUSES.PENDING, availableAt: { lte: now } },
        { status: OUTBOX_STATUSES.DISPATCHING, leasedUntil: { lt: now } },
      ],
    },
    orderBy: { availableAt: "asc" },
    take: limit,
    select: {
      id: true,
      jobName: true,
      payload: true,
      attempts: true,
      maxAttempts: true,
    },
  });

  for (const row of due) {
    const leaseUntil = new Date(now.getTime() + LEASE_MS);
    const claimed = await db.outboxEvent.updateMany({
      where: {
        id: row.id,
        OR: [
          { status: OUTBOX_STATUSES.PENDING, availableAt: { lte: now } },
          { status: OUTBOX_STATUSES.DISPATCHING, leasedUntil: { lt: now } },
        ],
      },
      data: {
        status: OUTBOX_STATUSES.DISPATCHING,
        leasedUntil: leaseUntil,
        attempts: { increment: 1 },
      },
    });
    if (claimed.count !== 1) continue;
    result.claimed += 1;

    const attempts = row.attempts + 1;
    try {
      await enqueue(asJobName(row.jobName), asPayload(row.payload));
      await db.outboxEvent.update({
        where: { id: row.id },
        data: {
          status: OUTBOX_STATUSES.DISPATCHED,
          dispatchedAt: now,
          lastError: null,
          leasedUntil: null,
        },
      });
      result.dispatched += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (attempts >= row.maxAttempts) {
        await db.outboxEvent.update({
          where: { id: row.id },
          data: {
            status: OUTBOX_STATUSES.FAILED,
            lastError: message,
            leasedUntil: null,
          },
        });
        result.failed += 1;
        logger.error("outbox.dispatch_exhausted", {
          outboxEventId: row.id,
          jobName: row.jobName,
          attempts,
          lastError: message,
        });
      } else {
        await db.outboxEvent.update({
          where: { id: row.id },
          data: {
            status: OUTBOX_STATUSES.PENDING,
            availableAt: new Date(now.getTime() + backoffMs(attempts)),
            lastError: message,
            leasedUntil: null,
          },
        });
        result.retried += 1;
      }
    }
  }

  return result;
}

export function scheduleOutboxDispatch(): void {
  void dispatchDueOutboxEvents().catch((err) => {
    logger.error("outbox.dispatch_after_commit_failed", {
      err: err instanceof Error ? err.message : String(err),
    });
  });
}

/**
 * Operator-initiated retry for an exhausted or failed outbox row.
 * Resets attempts so dispatch can claim the row again. Does not enqueue itself.
 */
export async function retryFailedOutboxEvent(input: {
  organizationId: string;
  eventKey: string;
}): Promise<boolean> {
  const retried = await db.outboxEvent.updateMany({
    where: {
      organizationId: input.organizationId,
      eventKey: input.eventKey,
      status: OUTBOX_STATUSES.FAILED,
    },
    data: {
      status: OUTBOX_STATUSES.PENDING,
      attempts: 0,
      availableAt: new Date(),
      lastError: null,
      leasedUntil: null,
    },
  });
  return retried.count === 1;
}

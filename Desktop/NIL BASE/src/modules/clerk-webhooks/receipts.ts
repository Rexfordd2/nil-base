import type { Prisma } from "@prisma/client";
import { db } from "@/lib/database";
import { TransientDependencyError } from "@/lib/errors";
import { logger } from "@/lib/observability";
import {
  CLERK_RECEIPT_LEASE_MS,
  CLERK_RECEIPT_MAX_ATTEMPTS,
  CLERK_RECEIPT_STATUSES,
} from "./constants";
import { applyClerkEvent } from "./process-event";

function isUniqueConflict(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: string }).code === "P2002"
  );
}

function parseSvixTimestamp(value: string): Date {
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0) {
    return new Date(seconds * 1000);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date();
  }
  return parsed;
}

export type ClerkWebhookAcceptResult = {
  ok: boolean;
  httpStatus: 200 | 500;
  outcome:
    | "processed"
    | "duplicate"
    | "retry"
    | "unsupported"
    | "persist_failed"
    | "in_flight"
    | "exhausted";
};

async function persistReceipt(input: {
  svixId: string;
  eventType: string;
  svixTimestamp: Date;
  payload: Prisma.InputJsonValue;
}): Promise<{ id: string; status: string } | null> {
  try {
    const created = await db.clerkWebhookReceipt.create({
      data: {
        svixId: input.svixId,
        eventType: input.eventType,
        svixTimestamp: input.svixTimestamp,
        payload: input.payload,
        status: CLERK_RECEIPT_STATUSES.RECEIVED,
        attempts: 0,
        maxAttempts: CLERK_RECEIPT_MAX_ATTEMPTS,
      },
      select: { id: true, status: true },
    });
    return created;
  } catch (err) {
    if (isUniqueConflict(err)) {
      return db.clerkWebhookReceipt.findUnique({
        where: { svixId: input.svixId },
        select: { id: true, status: true },
      });
    }
    throw err;
  }
}

async function processReceipt(receiptId: string, now: Date): Promise<ClerkWebhookAcceptResult> {
  const leaseUntil = new Date(now.getTime() + CLERK_RECEIPT_LEASE_MS);
  const claimed = await db.clerkWebhookReceipt.updateMany({
    where: {
      id: receiptId,
      OR: [
        { status: CLERK_RECEIPT_STATUSES.RECEIVED },
        { status: CLERK_RECEIPT_STATUSES.FAILED },
        { status: CLERK_RECEIPT_STATUSES.PROCESSING, leasedUntil: { lt: now } },
      ],
    },
    data: {
      status: CLERK_RECEIPT_STATUSES.PROCESSING,
      leasedUntil: leaseUntil,
      attempts: { increment: 1 },
    },
  });

  if (claimed.count !== 1) {
    const current = await db.clerkWebhookReceipt.findUnique({
      where: { id: receiptId },
      select: { status: true, leasedUntil: true },
    });
    if (current?.status === CLERK_RECEIPT_STATUSES.PROCESSED) {
      return { ok: true, httpStatus: 200, outcome: "duplicate" };
    }
    if (current?.status === CLERK_RECEIPT_STATUSES.UNSUPPORTED) {
      return { ok: true, httpStatus: 200, outcome: "unsupported" };
    }
    if (current?.status === CLERK_RECEIPT_STATUSES.EXHAUSTED) {
      return { ok: true, httpStatus: 200, outcome: "exhausted" };
    }
    return { ok: true, httpStatus: 200, outcome: "in_flight" };
  }

  const receipt = await db.clerkWebhookReceipt.findUnique({
    where: { id: receiptId },
    select: {
      id: true,
      eventType: true,
      payload: true,
      svixTimestamp: true,
      attempts: true,
      maxAttempts: true,
    },
  });
  if (!receipt) {
    return { ok: false, httpStatus: 500, outcome: "retry" };
  }

  const envelope = receipt.payload as { type?: string; data?: unknown };
  try {
    const applied = await applyClerkEvent({
      type: receipt.eventType,
      data: envelope.data,
      svixTimestamp: receipt.svixTimestamp,
    });
    await db.clerkWebhookReceipt.update({
      where: { id: receipt.id },
      data: {
        status:
          applied === "unsupported"
            ? CLERK_RECEIPT_STATUSES.UNSUPPORTED
            : CLERK_RECEIPT_STATUSES.PROCESSED,
        processedAt: now,
        lastError: null,
        leasedUntil: null,
      },
    });
    return {
      ok: true,
      httpStatus: 200,
      outcome: applied === "unsupported" ? "unsupported" : "processed",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const transient = err instanceof TransientDependencyError;
    const exhausted = receipt.attempts >= receipt.maxAttempts && !transient;
    await db.clerkWebhookReceipt.update({
      where: { id: receipt.id },
      data: {
        status: exhausted ? CLERK_RECEIPT_STATUSES.EXHAUSTED : CLERK_RECEIPT_STATUSES.FAILED,
        lastError: message,
        leasedUntil: null,
      },
    });
    logger.error("clerk.webhook.process_failed", {
      receiptId: receipt.id,
      eventType: receipt.eventType,
      transient,
      exhausted,
      error: message,
    });
    if (exhausted) {
      return { ok: true, httpStatus: 200, outcome: "exhausted" };
    }
    return { ok: false, httpStatus: 500, outcome: "retry" };
  }
}

export async function acceptVerifiedClerkWebhook(input: {
  svixId: string;
  svixTimestamp: string;
  event: { type: string; data: unknown };
}): Promise<ClerkWebhookAcceptResult> {
  const now = new Date();
  const svixTimestamp = parseSvixTimestamp(input.svixTimestamp);
  let receipt: { id: string; status: string } | null;
  try {
    receipt = await persistReceipt({
      svixId: input.svixId,
      eventType: input.event.type,
      svixTimestamp,
      payload: input.event as Prisma.InputJsonValue,
    });
  } catch (err) {
    logger.error("clerk.webhook.persist_failed", {
      svixId: input.svixId,
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, httpStatus: 500, outcome: "persist_failed" };
  }

  if (!receipt) {
    return { ok: false, httpStatus: 500, outcome: "persist_failed" };
  }

  if (receipt.status === CLERK_RECEIPT_STATUSES.PROCESSED) {
    return { ok: true, httpStatus: 200, outcome: "duplicate" };
  }
  if (receipt.status === CLERK_RECEIPT_STATUSES.UNSUPPORTED) {
    return { ok: true, httpStatus: 200, outcome: "unsupported" };
  }
  if (receipt.status === CLERK_RECEIPT_STATUSES.EXHAUSTED) {
    return { ok: true, httpStatus: 200, outcome: "exhausted" };
  }

  return processReceipt(receipt.id, now);
}

export async function recoverClerkWebhookReceipts(options?: {
  now?: Date;
  limit?: number;
}): Promise<{ recovered: number; retried: number }> {
  const now = options?.now ?? new Date();
  const due = await db.clerkWebhookReceipt.findMany({
    where: {
      OR: [
        { status: CLERK_RECEIPT_STATUSES.RECEIVED },
        { status: CLERK_RECEIPT_STATUSES.FAILED },
        { status: CLERK_RECEIPT_STATUSES.PROCESSING, leasedUntil: { lt: now } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: options?.limit ?? 20,
    select: { id: true },
  });

  let recovered = 0;
  let retried = 0;
  for (const row of due) {
    const result = await processReceipt(row.id, now);
    if (result.ok) recovered += 1;
    else retried += 1;
  }
  return { recovered, retried };
}

/**
 * Operator-initiated retry for an exhausted or failed Clerk receipt.
 * Resets the row to RECEIVED so recoverClerkWebhookReceipts can claim it.
 */
export async function retryClerkWebhookReceipt(svixId: string): Promise<boolean> {
  const retried = await db.clerkWebhookReceipt.updateMany({
    where: {
      svixId,
      status: {
        in: [CLERK_RECEIPT_STATUSES.FAILED, CLERK_RECEIPT_STATUSES.EXHAUSTED],
      },
    },
    data: {
      status: CLERK_RECEIPT_STATUSES.RECEIVED,
      attempts: 0,
      lastError: null,
      leasedUntil: null,
    },
  });
  return retried.count === 1;
}

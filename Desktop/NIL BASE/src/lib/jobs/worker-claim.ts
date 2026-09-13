import type { Prisma } from "@prisma/client";
import { db } from "@/lib/database";
import { WORKER_JOB_LEASE_MS } from "./recovery-schedule";
import { JOB_NAMES } from "./job-names";

export const WORKER_CLAIM_STATUSES = {
  CLAIMED: "CLAIMED",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
} as const;

export type WorkerClaimStatus =
  (typeof WORKER_CLAIM_STATUSES)[keyof typeof WORKER_CLAIM_STATUSES];

export const WORKER_CLAIM_JOBS = {
  DOCUMENT_EXTRACT: JOB_NAMES.DOCUMENT_EXTRACT,
  PACKET_AI_SUMMARY: JOB_NAMES.PACKET_AI_SUMMARY,
} as const;

function isUniqueConflict(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: string }).code === "P2002"
  );
}

export type WorkerClaimOutcome =
  | { outcome: "claimed"; claimId: string }
  | { outcome: "already_done" }
  | { outcome: "busy" };

/**
 * Atomically claims work for one org/job/entity. The unique constraint is the
 * concurrency control; updateMany is the expired-lease steal.
 */
export async function claimWorkerJob(input: {
  organizationId: string;
  jobName: string;
  entityId: string;
  now?: Date;
}): Promise<WorkerClaimOutcome> {
  const now = input.now ?? new Date();
  const leasedUntil = new Date(now.getTime() + WORKER_JOB_LEASE_MS);

  try {
    const created = await db.workerJobClaim.create({
      data: {
        organizationId: input.organizationId,
        jobName: input.jobName,
        entityId: input.entityId,
        status: WORKER_CLAIM_STATUSES.CLAIMED,
        attempts: 1,
        leasedUntil,
        lastError: null,
      },
      select: { id: true },
    });
    return { outcome: "claimed", claimId: created.id };
  } catch (err) {
    if (!isUniqueConflict(err)) throw err;
  }

  const existing = await db.workerJobClaim.findUnique({
    where: {
      organizationId_jobName_entityId: {
        organizationId: input.organizationId,
        jobName: input.jobName,
        entityId: input.entityId,
      },
    },
    select: { id: true, status: true, leasedUntil: true },
  });
  if (!existing) return { outcome: "busy" };
  if (existing.status === WORKER_CLAIM_STATUSES.COMPLETED) {
    return { outcome: "already_done" };
  }
  if (
    existing.status === WORKER_CLAIM_STATUSES.CLAIMED &&
    existing.leasedUntil &&
    existing.leasedUntil > now
  ) {
    return { outcome: "busy" };
  }

  const stolen = await db.workerJobClaim.updateMany({
    where: {
      id: existing.id,
      OR: [
        { status: WORKER_CLAIM_STATUSES.FAILED },
        { status: WORKER_CLAIM_STATUSES.CLAIMED, leasedUntil: { lt: now } },
      ],
    },
    data: {
      status: WORKER_CLAIM_STATUSES.CLAIMED,
      leasedUntil,
      attempts: { increment: 1 },
      lastError: null,
    },
  });
  if (stolen.count === 1) return { outcome: "claimed", claimId: existing.id };
  return { outcome: "busy" };
}

export async function completeWorkerJob(
  tx: Prisma.TransactionClient,
  claimId: string,
): Promise<void> {
  await tx.workerJobClaim.updateMany({
    where: {
      id: claimId,
      status: WORKER_CLAIM_STATUSES.CLAIMED,
    },
    data: {
      status: WORKER_CLAIM_STATUSES.COMPLETED,
      leasedUntil: null,
      lastError: null,
    },
  });
}

export async function failWorkerJob(claimId: string, error: string): Promise<void> {
  await db.workerJobClaim.updateMany({
    where: {
      id: claimId,
      status: WORKER_CLAIM_STATUSES.CLAIMED,
    },
    data: {
      status: WORKER_CLAIM_STATUSES.FAILED,
      leasedUntil: null,
      lastError: error.slice(0, 1000),
    },
  });
}

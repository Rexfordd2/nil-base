import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/database";
import { ValidationError } from "@/lib/errors";

export type AuditActor = { kind: "human"; userId: string } | { kind: "system"; name: string };

export const SYSTEM_ACTORS = {
  DOCUMENT_EXTRACT_WORKER: "DOCUMENT_EXTRACT_WORKER",
  PACKET_AI_SUMMARY_WORKER: "PACKET_AI_SUMMARY_WORKER",
  CLERK_WEBHOOK: "CLERK_WEBHOOK",
  OUTBOX_DISPATCHER: "OUTBOX_DISPATCHER",
} as const;

export type SystemActorName = (typeof SYSTEM_ACTORS)[keyof typeof SYSTEM_ACTORS];

const uuid = z.string().uuid();
const systemActorName = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z][A-Za-z0-9_-]*$/, "system actor name is invalid");

export type TransactionalAuditInput = {
  orgId: string;
  actor: AuditActor;
  entityType: string;
  entityId: string;
  action: string;
  before?: Prisma.InputJsonObject;
  after?: Prisma.InputJsonObject;
  metadata?: Prisma.InputJsonObject;
};

/** Strict counterpart to the legacy best-effort writer. Failure rolls back its caller's transaction. */
export async function appendTransactionalAudit(
  tx: Prisma.TransactionClient,
  input: TransactionalAuditInput,
): Promise<void> {
  if (
    !uuid.safeParse(input.orgId).success ||
    !uuid.safeParse(input.entityId).success ||
    (input.actor.kind === "human" && !uuid.safeParse(input.actor.userId).success)
  ) {
    throw new ValidationError("An audit reference is invalid.");
  }
  if (input.actor.kind === "system" && !systemActorName.safeParse(input.actor.name).success) {
    throw new ValidationError("An audit reference is invalid.");
  }
  await tx.auditEvent.create({
    data: {
      organizationId: input.orgId,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      actorUserId: input.actor.kind === "human" ? input.actor.userId : null,
      ...(input.before ? { before: input.before } : {}),
      ...(input.after ? { after: input.after } : {}),
      metadata: {
        ...input.metadata,
        actorKind: input.actor.kind,
        ...(input.actor.kind === "system" ? { systemActor: input.actor.name } : {}),
      },
    },
  });
}

/** Standalone strict write for workers and denial paths that are not already inside a mutation transaction. */
export async function writeStrictAudit(input: TransactionalAuditInput): Promise<void> {
  await db.$transaction(async (tx) => {
    await appendTransactionalAudit(tx, input);
  });
}

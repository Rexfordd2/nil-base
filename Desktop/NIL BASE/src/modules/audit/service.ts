/**
 * audit — public service functions.
 *
 * createAuditEvent is the ONE cross-domain write that all other domains call.
 * Convenience helpers (auditCreate, auditUpdate, auditStatusChange, auditFileUpload)
 * are provided for the four most common audited-action patterns.
 *
 * Critical invariants:
 * - Audit events are APPEND-ONLY. There is no update or delete path here.
 * - createAuditEvent NEVER throws. DB failures are logged and swallowed so
 *   that audit writes never roll back or block the primary operation.
 * - Call from services and server actions, NOT from UI components or client code.
 * - before/after payloads must be compact and JSON-safe (no circular refs, no Dates
 *   unless serialized, no undefined values).
 */
import { insertAuditEvent, queryAuditEvents } from "./queries";
import { logger } from "@/lib/observability";
import type {
  CreateAuditEventInput,
  AuditEventRecord,
  ListAuditEventsInput,
  AuditCreateInput,
  AuditUpdateInput,
  AuditStatusChangeInput,
  AuditFileUploadInput,
} from "./types";

/**
 * createAuditEvent — write a single audit event.
 *
 * This is the one approved cross-domain write. All other domains call this.
 * Never throws — errors are logged and swallowed to prevent audit writes from
 * rolling back or blocking the primary operation.
 */
export async function createAuditEvent(
  input: CreateAuditEventInput,
): Promise<void> {
  try {
    await insertAuditEvent({
      organizationId: input.orgId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      ...(input.actorUserId !== undefined
        ? { actorUserId: input.actorUserId }
        : {}),
      ...(input.before !== undefined ? { before: input.before } : {}),
      ...(input.after !== undefined ? { after: input.after } : {}),
      ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
    });
  } catch (err) {
    logger.error("audit.createAuditEvent: write failed", {
      err: err instanceof Error ? err.message : String(err),
      orgId: input.orgId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
    });
  }
}

/**
 * auditCreate — emits an audit event for an entity creation.
 * Generates action: "{entityType}.created"
 */
export async function auditCreate(input: AuditCreateInput): Promise<void> {
  return createAuditEvent({
    orgId: input.orgId,
    actorUserId: input.actorUserId,
    entityType: input.entityType,
    entityId: input.entityId,
    action: `${input.entityType.toLowerCase()}.created`,
    after: input.after,
    ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
  });
}

/**
 * auditUpdate — emits an audit event for an entity field update.
 * Generates action: "{entityType}.updated"
 * Pass only the changed fields in before/after to keep payloads compact.
 */
export async function auditUpdate(input: AuditUpdateInput): Promise<void> {
  return createAuditEvent({
    orgId: input.orgId,
    actorUserId: input.actorUserId,
    entityType: input.entityType,
    entityId: input.entityId,
    action: `${input.entityType.toLowerCase()}.updated`,
    before: input.before,
    after: input.after,
    ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
  });
}

/**
 * auditStatusChange — emits an audit event for a workflow status transition.
 * Generates action: "{entityType}.status.changed"
 * before: { status: fromStatus }, after: { status: toStatus }
 */
export async function auditStatusChange(
  input: AuditStatusChangeInput,
): Promise<void> {
  return createAuditEvent({
    orgId: input.orgId,
    actorUserId: input.actorUserId,
    entityType: input.entityType,
    entityId: input.entityId,
    action: `${input.entityType.toLowerCase()}.status.changed`,
    before: { status: input.fromStatus },
    after: { status: input.toStatus },
    ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
  });
}

/**
 * auditFileUpload — emits an audit event when a document is uploaded and linked.
 * Generates action: "document.uploaded"
 * after: { linkedEntityType, linkedEntityId }
 */
export async function auditFileUpload(
  input: AuditFileUploadInput,
): Promise<void> {
  return createAuditEvent({
    orgId: input.orgId,
    actorUserId: input.actorUserId,
    entityType: "Document",
    entityId: input.documentId,
    action: "document.uploaded",
    after: {
      linkedEntityType: input.linkedEntityType,
      linkedEntityId: input.linkedEntityId,
    },
    ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
  });
}

/**
 * listAuditEvents — paginated, filtered read of audit events for an org.
 * Requires orgId — cross-org reads are forbidden.
 */
export async function listAuditEvents(
  input: ListAuditEventsInput,
): Promise<{ events: AuditEventRecord[]; total: number }> {
  const { events, total } = await queryAuditEvents(input.orgId, {
    ...(input.entityType !== undefined ? { entityType: input.entityType } : {}),
    ...(input.entityId !== undefined ? { entityId: input.entityId } : {}),
    ...(input.actorUserId !== undefined
      ? { actorUserId: input.actorUserId }
      : {}),
    ...(input.fromDate !== undefined ? { fromDate: input.fromDate } : {}),
    ...(input.toDate !== undefined ? { toDate: input.toDate } : {}),
    ...(input.page !== undefined ? { page: input.page } : {}),
    ...(input.pageSize !== undefined ? { pageSize: input.pageSize } : {}),
  });

  return {
    events: events.map((e) => ({
      id: e.id,
      orgId: e.organizationId,
      action: e.action,
      entityType: e.entityType,
      entityId: e.entityId,
      actorUserId: e.actorUserId,
      before: e.before as Record<string, unknown> | null,
      after: e.after as Record<string, unknown> | null,
      metadata: e.metadata as Record<string, unknown> | null,
      createdAt: e.createdAt,
    })),
    total,
  };
}

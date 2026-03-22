/**
 * Audit domain types.
 *
 * Naming note: app-level types use "orgId" which maps to the Prisma "organizationId" field.
 * The queries layer is responsible for that translation.
 */

export interface CreateAuditEventInput {
  orgId: string;
  action: string;
  entityType: string;
  entityId: string;
  /** Null for system/worker actions that have no authenticated actor. */
  actorUserId?: string;
  /** Compact JSON-safe snapshot of the state before the change. */
  before?: Record<string, unknown>;
  /** Compact JSON-safe snapshot of the state after the change. */
  after?: Record<string, unknown>;
  /** Additional context (job ID, source tag, etc.). Must be JSON-safe. */
  metadata?: Record<string, unknown>;
}

export interface AuditEventRecord {
  id: string;
  orgId: string;
  action: string;
  entityType: string;
  entityId: string;
  actorUserId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface ListAuditEventsInput {
  orgId: string;
  entityType?: string;
  entityId?: string;
  actorUserId?: string;
  fromDate?: Date;
  toDate?: Date;
  page?: number;
  pageSize?: number;
}

// ---- Common audited-action helper input types ----

/** Input for auditing an entity creation. action: "{entityType}.created" */
export interface AuditCreateInput {
  orgId: string;
  actorUserId: string;
  entityType: string;
  entityId: string;
  /** State of the entity after creation. Keep compact — omit large blobs. */
  after: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

/** Input for auditing an entity field update. action: "{entityType}.updated" */
export interface AuditUpdateInput {
  orgId: string;
  actorUserId: string;
  entityType: string;
  entityId: string;
  /** State of the entity before the update. Keep compact — only changed fields. */
  before: Record<string, unknown>;
  /** State of the entity after the update. Keep compact — only changed fields. */
  after: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

/** Input for auditing a workflow status transition. action: "{entityType}.status.changed" */
export interface AuditStatusChangeInput {
  orgId: string;
  actorUserId: string;
  entityType: string;
  entityId: string;
  fromStatus: string;
  toStatus: string;
  metadata?: Record<string, unknown>;
}

/** Input for auditing a document upload linkage. action: "document.uploaded" */
export interface AuditFileUploadInput {
  orgId: string;
  actorUserId: string;
  documentId: string;
  linkedEntityType: string;
  linkedEntityId: string;
  metadata?: Record<string, unknown>;
}

/**
 * audit — public module entrypoint.
 *
 * ALL other modules import audit helpers from here.
 * createAuditEvent is the one approved cross-domain write.
 * The convenience helpers (auditCreate, auditUpdate, auditStatusChange, auditFileUpload)
 * cover the four common audited-action patterns.
 *
 * Rules:
 * - Never call these from client components or client code.
 * - Always call from service functions or server actions, after the primary operation.
 * - Audit writes never throw — DB failures are logged and swallowed.
 */
export {
  createAuditEvent,
  auditCreate,
  auditUpdate,
  auditStatusChange,
  auditFileUpload,
  listAuditEvents,
} from "./service";
export {
  appendTransactionalAudit,
  writeStrictAudit,
  SYSTEM_ACTORS,
} from "./transactional";
export type { AuditActor, SystemActorName, TransactionalAuditInput } from "./transactional";
export type {
  CreateAuditEventInput,
  AuditEventRecord,
  ListAuditEventsInput,
  AuditCreateInput,
  AuditUpdateInput,
  AuditStatusChangeInput,
  AuditFileUploadInput,
} from "./types";

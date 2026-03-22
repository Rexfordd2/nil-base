import { z } from "zod";

export const createAuditEventSchema = z.object({
  orgId: z.string().uuid(),
  action: z.string().min(1).max(100),
  entityType: z.string().min(1).max(50),
  entityId: z.string().uuid(),
  /** Null/undefined for system or worker actions with no authenticated actor. */
  actorUserId: z.string().uuid().optional(),
  /** JSON-safe key/value snapshot of state before the change. */
  before: z.record(z.unknown()).optional(),
  /** JSON-safe key/value snapshot of state after the change. */
  after: z.record(z.unknown()).optional(),
  /** Additional context fields (job ID, source tag, etc.). Must be JSON-safe. */
  metadata: z.record(z.unknown()).optional(),
});

export type CreateAuditEventValidated = z.infer<typeof createAuditEventSchema>;

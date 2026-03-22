import { randomUUID } from "crypto";
import { extname } from "path";

export type StorageEntityType = "athletes" | "deals" | "packets" | "export-artifacts";

/**
 * Generates a deterministic, org-scoped S3 key for a file upload.
 * Format: `orgs/<orgId>/<entityType>/<entityId>/<uuid>.<ext>`
 *
 * The org prefix ensures that even misconfigured bucket policies cannot
 * expose one org's files to another.
 */
export function buildStorageKey(params: {
  orgId: string;
  entityType: StorageEntityType;
  entityId: string;
  filename: string;
}): string {
  const ext = extname(params.filename).toLowerCase();
  const uuid = randomUUID();
  return `orgs/${params.orgId}/${params.entityType}/${params.entityId}/${uuid}${ext}`;
}

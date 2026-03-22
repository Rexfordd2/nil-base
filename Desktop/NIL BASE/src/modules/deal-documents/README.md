# Module: deal-documents

**Task graph step:** Phase 1 / step 1.5
**Status:** Stub — not implemented

## Owns
- Document metadata records
- Pre-signed upload URL generation (client uploads directly to S3)
- Signed download URL generation (15-minute TTL)
- Extraction status lifecycle

## Security rules
- The raw storage key (S3 path) is NEVER returned to the client
- All client access is via short-lived signed URLs generated server-side
- Bucket key format: `orgs/<orgId>/<entityType>/<entityId>/<uuid>.<ext>`

## Boundary rules
- Calls `@/lib/storage` for S3 operations
- Calls `@/modules/audit` after upload and download events
- Extraction jobs are enqueued via `@/lib/jobs` after confirmUpload

/**
 * Storage adapter — S3-compatible object store helpers.
 *
 * Rules:
 * - Business modules MUST NOT import @aws-sdk directly.
 *   They call functions from this adapter only.
 * - Blob storage keys are NEVER exposed to the client.
 *   Callers receive short-lived signed URLs instead.
 * - Key structure: `orgs/<orgId>/<entityType>/<entityId>/<uuid>.<ext>`
 *   This enforces org-level isolation at the storage layer.
 *
 * TODO (Phase 1 / step 1.5): implement once the documents domain is built.
 */
export { generateUploadUrl } from "./generate-upload-url";
export { DOCUMENT_UPLOAD_TIMEOUT_MS, mimeTypeForFileName, putDocumentBytes } from "./upload-attempt";
export { generateDownloadUrl } from "./generate-download-url";
export { buildStorageKey } from "./build-storage-key";
export { uploadArtifact } from "./upload-artifact";

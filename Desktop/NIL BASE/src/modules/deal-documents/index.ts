/**
 * deal-documents — public module entrypoint.
 * Other modules import ONLY from this file.
 */
export {
  requestUploadUrl,
  confirmUpload,
  abandonPendingUpload,
  getDownloadUrl,
  attachDocumentToDeal,
  listDocumentsForDeal,
  listDocumentsForAthlete,
  listDocumentsForEntity,
} from "./service";
export type {
  DocumentRecord,
  CreateDocumentInput,
  ExtractionStatus,
  UploadUrlResult,
} from "./types";

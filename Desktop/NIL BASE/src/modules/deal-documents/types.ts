export type ExtractionStatus = "PENDING" | "PROCESSING" | "DONE" | "FAILED";

export interface CreateDocumentInput {
  orgId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByUserId: string;
  athleteId?: string | null;
  dealId?: string | null;
}

export interface DocumentRecord {
  id: string;
  orgId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  athleteId: string | null;
  dealId: string | null;
  extractionStatus: ExtractionStatus;
  uploadedById: string;
  createdAt: Date;
}

export interface UploadUrlResult {
  documentId: string;
  uploadUrl: string;
  storageKey: string;
  expiresAt: Date;
}

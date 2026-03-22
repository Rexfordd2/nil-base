export type ExportType = "PACKET_PDF" | "AUDIT_CSV" | "RECORD_CSV";
export type ExportStatus = "QUEUED" | "PROCESSING" | "READY" | "FAILED";

export interface RequestExportInput {
  orgId: string;
  type: ExportType;
  requestedByUserId: string;
  linkedEntityType?: string;
  linkedEntityId?: string;
  /** If type is PACKET_PDF, the packet to export. */
  packetId?: string;
  dealId?: string;
  athleteId?: string;
}

export interface ExportArtifactRecord {
  id: string;
  orgId: string;
  type: ExportType;
  status: ExportStatus;
  packetId: string | null;
  dealId: string | null;
  athleteId: string | null;
  storageKey: string | null;
  mimeType: string | null;
  filename: string | null;
  metadataJson: Record<string, unknown> | null;
  failureReason: string | null;
  requestedByUserId: string;
  completedAt: Date | null;
  failedAt: Date | null;
  createdAt: Date;
  /** Short-lived signed download URL — only present when status=READY. */
  downloadUrl?: string;
}

/** Kept for backward compat with old stub callers. */
export interface ExportArtifactSummary {
  id: string;
  orgId: string;
  type: ExportType;
  status: ExportStatus;
  createdAt: Date;
  completedAt: Date | null;
  downloadUrl?: string;
}

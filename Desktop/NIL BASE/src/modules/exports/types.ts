export type ExportType = "PACKET_PDF" | "AUDIT_CSV" | "RECORD_CSV";
export type ExportStatus = "QUEUED" | "PROCESSING" | "READY" | "FAILED";

export interface RequestExportInput {
  orgId: string;
  type: ExportType;
  requestedByUserId: string;
  linkedEntityType?: string;
  linkedEntityId?: string;
}

export interface ExportArtifactSummary {
  id: string;
  orgId: string;
  type: ExportType;
  status: ExportStatus;
  createdAt: Date;
  completedAt: Date | null;
}

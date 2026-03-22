export type PortalTaskStatus = "PENDING" | "COMPLETE" | "REJECTED";
export type PortalTaskType = "MISSING_EVIDENCE" | "APPROVAL_REQUIRED";

export interface PortalTaskRecord {
  id: string;
  orgId: string;
  athleteId: string;
  dealId: string;
  packetId: string | null;
  type: PortalTaskType;
  status: PortalTaskStatus;
  title: string;
  description: string | null;
  checklistCode: string | null;
  requestedDocumentLabel: string | null;
  requiresApproval: boolean;
  dueDate: Date | null;
  createdByUserId: string;
  completedAt: Date | null;
  rejectedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Summary shape for athlete-facing task list. */
export interface PortalTaskSummary {
  id: string;
  type: PortalTaskType;
  status: PortalTaskStatus;
  title: string;
  description: string | null;
  requestedDocumentLabel: string | null;
  requiresApproval: boolean;
  dueDate: Date | null;
  dealId: string;
  packetId: string | null;
  completedAt: Date | null;
  rejectedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  /** Documents submitted by the athlete against this task. */
  submittedDocuments: Array<{
    id: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: Date;
  }>;
}

export interface AthletePortalContext {
  athleteId: string;
  athleteFirstName: string;
  athleteLastName: string;
  orgId: string;
  pendingTaskCount: number;
  deals: Array<{
    id: string;
    title: string;
    category: string;
    status: string;
  }>;
}

export interface CreateMissingItemTaskInput {
  orgId: string;
  athleteId: string;
  dealId: string;
  packetId?: string;
  type?: PortalTaskType;
  title: string;
  description?: string;
  checklistCode?: string;
  requestedDocumentLabel?: string;
  requiresApproval?: boolean;
  dueDate?: Date;
}

export interface SubmitEvidenceInput {
  orgId: string;
  taskId: string;
  dealId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}

export interface EvidenceSubmission {
  documentId: string;
  storageKey: string;
  uploadUrl: string;
  expiresAt: Date;
}

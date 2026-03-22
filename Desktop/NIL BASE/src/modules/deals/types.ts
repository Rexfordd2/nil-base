export type DealStatus =
  | "DRAFT"
  | "REVIEW"
  | "NEEDS_INFO"
  | "READY"
  | "SUBMITTED"
  | "REVISED"
  | "CLOSED";

export type DealCategory =
  | "ENDORSEMENT"
  | "APPEARANCE"
  | "SOCIAL_MEDIA"
  | "LICENSING"
  | "ASSOCIATED_ENTITY"
  | "OTHER";

export type DealSourceTag = "EMAIL" | "DM" | "INTAKE_FORM" | "DOCUMENT_UPLOAD" | "MANUAL";

export type CompensationStructure = "FLAT_FEE" | "ROYALTY" | "EQUITY" | "IN_KIND" | "HYBRID";

export type DeliverableCompletionState = "PENDING" | "COMPLETE" | "WAIVED";

// ─── Input types ──────────────────────────────────────────────────────────────

export interface CreateDealInput {
  orgId: string;
  athleteId: string;
  title: string;
  category: DealCategory;
  counterpartyName: string;
  counterpartyType?: string;
  compensationValue?: number;
  compensationStructure?: CompensationStructure;
  startDate?: Date;
  endDate?: Date;
  dueDate?: Date;
  sourceTag: DealSourceTag;
}

export interface UpdateDealInput {
  title?: string;
  category?: DealCategory;
  counterpartyName?: string;
  counterpartyType?: string | null;
  compensationValue?: number | null;
  compensationStructure?: CompensationStructure | null;
  startDate?: Date | null;
  endDate?: Date | null;
  dueDate?: Date | null;
  sourceTag?: DealSourceTag;
  assignedReviewerId?: string | null;
  changeNote?: string;
}

export interface AddDealPartyInput {
  orgId: string;
  dealId: string;
  name: string;
  role: string;
  email?: string;
  phone?: string;
  notes?: string;
}

export interface UpdateDealPartyInput {
  name?: string;
  role?: string;
  email?: string | null;
  phone?: string | null;
  notes?: string | null;
}

export interface AddDeliverableInput {
  orgId: string;
  dealId: string;
  title: string;
  dueDate?: Date;
}

export interface UpdateDeliverableInput {
  title?: string;
  dueDate?: Date | null;
  completionState?: DeliverableCompletionState;
}

// ─── Record types ─────────────────────────────────────────────────────────────

export interface DealSummary {
  id: string;
  orgId: string;
  athleteId: string;
  title: string;
  category: DealCategory;
  counterpartyName: string | null;
  status: DealStatus;
  sourceTag: DealSourceTag;
  createdAt: Date;
  updatedAt: Date;
}

export interface DealPartyRecord {
  id: string;
  name: string;
  role: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  createdAt: Date;
}

export interface DeliverableRecord {
  id: string;
  title: string;
  dueDate: Date | null;
  completionState: DeliverableCompletionState;
  createdAt: Date;
  updatedAt: Date;
}

export interface DealDocumentRecord {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  extractionStatus: string;
  uploadedById: string;
  createdAt: Date;
}

export interface RevisionRecord {
  id: string;
  revisionNumber: number;
  snapshotJson: Record<string, unknown>;
  changedById: string;
  changeNote: string | null;
  createdAt: Date;
}

export interface DealDetail {
  id: string;
  orgId: string;
  athleteId: string;
  title: string;
  category: DealCategory;
  status: DealStatus;
  sourceTag: DealSourceTag;
  counterpartyName: string | null;
  counterpartyType: string | null;
  compensationValue: number | null;
  compensationStructure: CompensationStructure | null;
  startDate: Date | null;
  endDate: Date | null;
  dueDate: Date | null;
  assignedReviewerId: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  parties: DealPartyRecord[];
  deliverables: DeliverableRecord[];
  documents: DealDocumentRecord[];
}

// ─── Completeness check ───────────────────────────────────────────────────────
// Re-exported from shared lib so existing imports of these types from @/modules/deals continue to work.

export type { CompletenessIssueCode, CompletenessResult } from "@/lib/completeness";

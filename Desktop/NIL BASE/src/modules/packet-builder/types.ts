/**
 * Named input/output shapes for the packet-builder domain.
 * PRIVATE — do not import from outside this module. Use index.ts exports only.
 */

// ─── Structured packet sections ───────────────────────────────────────────────

export interface PacketAthleteSummary {
  athleteId: string;
  fullName: string;
  sport: string;
  position: string | null;
  eligibilityStatus: string;
  currentSchool: string | null;
}

export interface PacketDealSummary {
  dealId: string;
  title: string;
  category: string;
  counterpartyName: string | null;
  counterpartyType: string | null;
  compensationValue: number | null;
  compensationStructure: string | null;
  startDate: string | null;
  endDate: string | null;
  dueDate: string | null;
  sourceTag: string;
  status: string;
  assignedReviewerId: string | null;
  dealRevisionNumber: number | null;
}

export interface PacketDeliverableSummary {
  id: string;
  title: string;
  dueDate: string | null;
  completionState: string;
}

export interface PacketIssueSummary {
  id: string;
  type: string;
  severity: string;
  status: string;
  note: string | null;
  resolutionNote: string | null;
}

export interface PacketSummaryJson {
  athlete: PacketAthleteSummary;
  deal: PacketDealSummary;
  deliverables: PacketDeliverableSummary[];
  reviewerContext: {
    assignedReviewerId: string | null;
    openIssueCount: number;
    resolvedIssueCount: number;
    dismissedIssueCount: number;
  };
  issues: PacketIssueSummary[];
  generatedAt: string;
}

// ─── Evidence checklist ───────────────────────────────────────────────────────

export interface EvidenceChecklistItem {
  code: string;
  label: string;
  detail: string | null;
}

export interface EvidenceChecklist {
  /** Evidence that is present and satisfied. */
  present: EvidenceChecklistItem[];
  /** Evidence that is missing but not blocking. */
  missing: EvidenceChecklistItem[];
  /**
   * Blocking gaps: missing evidence that prevents submission
   * (open HIGH/CRITICAL risk issues or required field completeness failures).
   */
  blocking: EvidenceChecklistItem[];
  /**
   * Follow-up items tied to open risk issues (reviewer next-step instructions).
   */
  followUps: Array<
    EvidenceChecklistItem & { issueId: string; severity: string }
  >;
  /** True when no blocking items remain. Missing items are surfaced as warnings but do not prevent packet generation. */
  isReady: boolean;
}

// ─── Document manifest ────────────────────────────────────────────────────────

export interface ManifestDocumentEntry {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  extractionStatus: string;
}

export interface PacketManifest {
  documents: ManifestDocumentEntry[];
  totalCount: number;
  snapshotAt: string;
}

// ─── Denial result ────────────────────────────────────────────────────────────

export interface PacketGenerationDenial {
  allowed: false;
  reasons: string[];
}

export interface PacketGenerationAllowed {
  allowed: true;
}

export type CanGenerateResult = PacketGenerationDenial | PacketGenerationAllowed;

// ─── Service input / output shapes ────────────────────────────────────────────

export interface GeneratePacketInput {
  orgId: string;
  dealId: string;
  generatedByUserId?: string;
}

export interface GetPacketInput {
  orgId: string;
  packetId: string;
}

export interface ListPacketsInput {
  orgId: string;
  dealId: string;
}

export interface MarkPacketExportedInput {
  orgId: string;
  packetId: string;
}

/** Full packet record returned to service callers and page components (via actions). */
export interface PacketRecord {
  id: string;
  dealId: string;
  orgId: string;
  version: number;
  summaryJson: PacketSummaryJson | null;
  evidenceChecklistJson: EvidenceChecklist | null;
  manifestJson: PacketManifest | null;
  includedDocumentIds: string[];
  dealRevisionNumber: number | null;
  generatedById: string;
  exportedAt: Date | null;
  exportedByUserId: string | null;
  /** AI-drafted narrative summary accepted by a reviewer. null until a reviewer accepts. */
  narrativeSummary: string | null;
  /** True when narrativeSummary was populated from an accepted AI suggestion. */
  narrativeSummaryAiGenerated: boolean;
  createdAt: Date;
}

/**
 * Legacy public type kept for backward-compat.
 * @deprecated Use PacketRecord instead.
 */
export interface PacketSummary {
  id: string;
  dealId: string;
  orgId: string;
  version: number;
  generatedSummary: string | null;
  summaryAiGenerated: boolean;
  includedDocumentIds: string[];
  exportArtifactId: string | null;
  createdAt: Date;
}

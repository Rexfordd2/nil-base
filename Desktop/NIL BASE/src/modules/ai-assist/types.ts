/**
 * Named input/output shapes for the ai-assist domain.
 * PRIVATE — do not import from outside this module. Use index.ts exports only.
 */

// ─── Enums (mirrored from Prisma schema for type-safe usage in service layer) ─

export type AiRunJobType = "DOCUMENT_EXTRACTION" | "PACKET_SUMMARY" | "FOLLOW_UP_QUESTIONS";
export type AiRunStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
export type AiSuggestionKind = "CLAUSE_EXTRACTION" | "KEY_TERM" | "RED_FLAG" | "PACKET_SUMMARY" | "FOLLOW_UP_QUESTION";
export type AiSuggestionStatus = "PENDING_REVIEW" | "ACCEPTED" | "REJECTED" | "EDITED";

// ─── Context builder output types ─────────────────────────────────────────────

/** Serialisable deal context passed to the LLM prompt. No secrets or blobs. */
export interface DealAiContext {
  orgId: string;
  dealId: string;
  athleteName: string;
  athleteSport: string;
  athleteEligibilityStatus: string;
  dealTitle: string;
  dealCategory: string;
  counterpartyName: string | null;
  compensationValue: number | null;
  compensationStructure: string | null;
  startDate: string | null;
  endDate: string | null;
  openIssueCount: number;
  documentCount: number;
  deliverableCount: number;
}

/** Serialisable packet context passed to the LLM summary prompt. */
export interface PacketAiContext {
  orgId: string;
  packetId: string;
  dealId: string;
  athleteName: string;
  dealTitle: string;
  dealCategory: string;
  openIssueCount: number;
  resolvedIssueCount: number;
  documentCount: number;
  summaryJson: Record<string, unknown> | null;
}

// ─── Extraction job input / output ────────────────────────────────────────────

export interface ExtractionJobInput {
  documentId: string;
  dealId: string;
  orgId: string;
}

export interface SourceSnippet {
  /** Verbatim quoted text from the source document. */
  text: string;
  /** Page or section reference, if determinable. */
  location?: string;
}

export interface ExtractedItem {
  label: string;
  content: string;
  sourceSnippet: SourceSnippet | null;
}

export interface ExtractionResult {
  success: boolean;
  failureReason?: string;
  keyTerms: ExtractedItem[];
  clauses: ExtractedItem[];
  redFlags: Array<ExtractedItem & { severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" }>;
  modelId: string;
  latencyMs: number;
}

// ─── Packet summary input / output ────────────────────────────────────────────

export interface SummaryDraftInput {
  dealId: string;
  packetId: string;
  orgId: string;
}

export interface SummaryDraftResult {
  success: boolean;
  failureReason?: string;
  narrativeSummary: string | null;
  followUpQuestions: Array<{ question: string; missingField: string; sourceSnippet: SourceSnippet | null }>;
  sourceSnippets: SourceSnippet[];
  modelId: string;
  latencyMs: number;
}

// ─── DB record shapes ─────────────────────────────────────────────────────────

export interface AiRunRecord {
  id: string;
  orgId: string;
  jobType: AiRunJobType;
  status: AiRunStatus;
  documentId: string | null;
  dealId: string | null;
  packetId: string | null;
  failureReason: string | null;
  latencyMs: number | null;
  modelId: string | null;
  createdAt: Date;
}

export interface AiSuggestionRecord {
  id: string;
  orgId: string;
  runId: string;
  dealId: string | null;
  documentId: string | null;
  packetId: string | null;
  kind: AiSuggestionKind;
  label: string;
  content: string;
  sourceSnippet: string | null;
  editedContent: string | null;
  status: AiSuggestionStatus;
  reviewerNote: string | null;
  decidedByUserId: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}

// ─── Reviewer action inputs ───────────────────────────────────────────────────

export interface AcceptAiSuggestionInput {
  orgId: string;
  suggestionId: string;
  /** Reviewer-edited content (for EDITED kind). Falls back to original content. */
  editedContent?: string;
}

export interface RejectAiSuggestionInput {
  orgId: string;
  suggestionId: string;
  reviewerNote?: string;
}

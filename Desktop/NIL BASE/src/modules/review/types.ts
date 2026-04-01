/**
 * Named input/output shapes for the review domain.
 * PRIVATE — do not import from outside this module. Use index.ts exports only.
 */
import type { CompletenessIssueCode } from "@/lib/completeness";

export type RiskSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type RiskIssueStatus = "OPEN" | "NEEDS_REVIEW" | "RESOLVED" | "DISMISSED";

// ─── Input types ──────────────────────────────────────────────────────────────

export interface AssignReviewerInput {
  orgId: string;
  dealId: string;
  /** Pass null to unassign. */
  reviewerUserId: string | null;
}

export interface CreateRiskIssueInput {
  orgId: string;
  dealId: string;
  /** Short label for the issue category, e.g. "MISSING_BUSINESS_PURPOSE". */
  type: string;
  severity: RiskSeverity;
  /** Next-step instructions for the team. Stored in RiskIssue.note. */
  note?: string;
  /** User to assign as the issue reviewer. */
  reviewerUserId?: string;
}

export interface UpdateRiskIssueInput {
  orgId: string;
  issueId: string;
  type?: string;
  severity?: RiskSeverity;
  status?: RiskIssueStatus;
  /** Next-step instructions. */
  note?: string;
  resolutionNote?: string;
  reviewerUserId?: string | null;
}

export interface ResolveRiskIssueInput {
  orgId: string;
  issueId: string;
  /** Required summary of how the issue was resolved. */
  resolutionNote: string;
}

export interface DismissRiskIssueInput {
  orgId: string;
  issueId: string;
  /** Optional rationale for dismissal. */
  resolutionNote?: string;
}

// ─── Record types ─────────────────────────────────────────────────────────────

export interface RiskIssueRecord {
  id: string;
  dealId: string;
  orgId: string;
  type: string;
  severity: RiskSeverity;
  status: RiskIssueStatus;
  /** User ID of the assigned reviewer, if any. */
  reviewerId: string | null;
  /** Next-step instructions (stored in RiskIssue.note per schema). */
  note: string | null;
  resolutionNote: string | null;
  /** True when this issue was created from an accepted AI suggestion. */
  aiGenerated: boolean;
  /** Quoted source text from the original document (present when aiGenerated is true). */
  sourceSnippet: string | null;
  /** ID of the AiSuggestion that produced this issue (soft reference). */
  aiSuggestionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DealReviewState {
  dealId: string;
  assignedReviewerId: string | null;
  completeness: {
    isComplete: boolean;
    missingFields: CompletenessIssueCode[];
  };
  issues: RiskIssueRecord[];
  openCount: number;
  needsReviewCount: number;
  resolvedCount: number;
  dismissedCount: number;
}

/** Structured gating denial result. `allowed: false` means the action is blocked. */
export interface GatingResult {
  allowed: boolean;
  /** Human-readable reasons explaining why the action is blocked. Empty when allowed. */
  reasons: string[];
}

// ─── Backward-compat export (was used by existing index.ts) ───────────────────

export interface RiskIssueSummary {
  id: string;
  dealId: string;
  orgId: string;
  type: string;
  severity: RiskSeverity;
  status: RiskIssueStatus;
  createdAt: Date;
}

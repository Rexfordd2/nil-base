/**
 * review — public module entrypoint.
 * Other modules MUST import only from this file, never from:
 *   service.ts, queries.ts, validators.ts, or types.ts directly.
 */
export {
  assignReviewerToDeal,
  createRiskIssue,
  updateRiskIssue,
  resolveRiskIssue,
  dismissRiskIssue,
  listRiskIssuesForDeal,
  getDealReviewState,
  canMarkDealReady,
  canSubmitDeal,
  countOpenIssues,
} from "./service";

export type {
  RiskIssueRecord,
  RiskIssueSummary,
  RiskSeverity,
  RiskIssueStatus,
  DealReviewState,
  GatingResult,
  AssignReviewerInput,
  CreateRiskIssueInput,
  UpdateRiskIssueInput,
  ResolveRiskIssueInput,
  DismissRiskIssueInput,
} from "./types";

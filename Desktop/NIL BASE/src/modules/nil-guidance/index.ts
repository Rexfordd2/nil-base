export {
  GUIDANCE_LAST_REVIEWED,
  RULE_SOURCES,
  ruleById,
} from "./sources";
export type { RuleClassification, RuleSource } from "./sources";
export {
  GUIDANCE_DISCLAIMER,
  INTERNAL_STATUS_LABELS,
  OFFICIAL_OUTCOME_LABELS,
  addWeekdays,
  analyzeDeal,
  assessOfficialClearance,
  assessReporting,
  blankDealTerms,
  compensationTotal,
  evaluateGuardianAccess,
  isDivisionIReportingPathway,
  rightsFor,
} from "./engine";
export type {
  AgeBand,
  AssociatedEntityAnswer,
  ChecklistItem,
  DealAnalysis,
  DealTermsInput,
  GuidanceFinding,
  GuidancePathway,
  GuidanceProfile,
  OfficialClearanceInput,
  ReportingAssessment,
  SchoolAffiliation,
} from "./engine";

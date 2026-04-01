export type DemoQueueState =
  | "IN_REVIEW"
  | "FLAGGED"
  | "REVISION_NEEDED"
  | "READY"
  | "SUBMITTED"
  | "CLEARED"
  | "BLOCKED";

export type DemoPacketStatus =
  | "MISSING_DOCS"
  | "DRAFTING"
  | "READY_FOR_EXPORT"
  | "EXPORTED";

export type DemoRiskSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface DemoAthlete {
  id: string;
  name: string;
  sport: string;
  school: string;
}

export interface DemoRep {
  id: string;
  name: string;
  role: string;
}

export interface DemoCase {
  id: string;
  athleteId: string;
  repId: string;
  attorneyOwner?: string;
  counterparty: string;
  deadline: string;
  updatedAt: string;
  state: DemoQueueState;
  packetStatus: DemoPacketStatus;
  riskSeverity: DemoRiskSeverity;
  note: string;
  collectiveRelated: boolean;
  transferContinuityCase: boolean;
}

export interface DemoCaseNarrative {
  headline: string;
  whyFlagged: string;
  whatHappensNext: string;
}

export const demoAthletes: DemoAthlete[] = [
  {
    id: "ATH-22017",
    name: "Arianna Cole",
    sport: "Women's Basketball",
    school: "Florida State",
  },
  {
    id: "ATH-22019",
    name: "Malik Thompson",
    sport: "Football",
    school: "Texas",
  },
  {
    id: "ATH-22021",
    name: "Jordan Reyes",
    sport: "Men's Soccer",
    school: "Wake Forest",
  },
  {
    id: "ATH-22023",
    name: "Talia Brooks",
    sport: "Women's Volleyball",
    school: "USC",
  },
];

export const demoReps: DemoRep[] = [
  { id: "REP-101", name: "Reese Salinas", role: "Lead Representative" },
  { id: "REP-102", name: "Devin Avery", role: "Senior Operator Rep" },
];

export const demoCases: DemoCase[] = [
  {
    id: "DEAL-1045",
    athleteId: "ATH-22017",
    repId: "REP-101",
    attorneyOwner: "K. Patel",
    counterparty: "AthleteFuel Collective",
    deadline: "2026-03-30",
    updatedAt: "2026-03-28 12:14",
    state: "FLAGGED",
    packetStatus: "MISSING_DOCS",
    riskSeverity: "CRITICAL",
    note: "Primary flagged case: unresolved equity logic and missing affiliate-control evidence block clearance.",
    collectiveRelated: true,
    transferContinuityCase: false,
  },
  {
    id: "DEAL-1042",
    athleteId: "ATH-22019",
    repId: "REP-102",
    counterparty: "Metro Collective Partners",
    deadline: "2026-03-31",
    updatedAt: "2026-03-28 11:32",
    state: "FLAGGED",
    packetStatus: "DRAFTING",
    riskSeverity: "HIGH",
    note: "Collective terms reference performance incentives without verifiable delivery controls.",
    collectiveRelated: true,
    transferContinuityCase: false,
  },
  {
    id: "DEAL-1038",
    athleteId: "ATH-22021",
    repId: "REP-102",
    counterparty: "Summit Sports Media",
    deadline: "2026-04-01",
    updatedAt: "2026-03-28 10:06",
    state: "REVISION_NEEDED",
    packetStatus: "DRAFTING",
    riskSeverity: "MEDIUM",
    note: "Returned for revision after reviewer requested measurable business-purpose outputs.",
    collectiveRelated: false,
    transferContinuityCase: false,
  },
  {
    id: "DEAL-1034",
    athleteId: "ATH-22023",
    repId: "REP-101",
    counterparty: "Prime Apparel Group",
    deadline: "2026-03-29",
    updatedAt: "2026-03-28 09:45",
    state: "READY",
    packetStatus: "READY_FOR_EXPORT",
    riskSeverity: "LOW",
    note: "Ready case: required evidence complete, approvals logged, and packet export controls satisfied.",
    collectiveRelated: false,
    transferContinuityCase: false,
  },
  {
    id: "DEAL-1029",
    athleteId: "ATH-22017",
    repId: "REP-101",
    counterparty: "Coastline Brand House",
    deadline: "2026-03-25",
    updatedAt: "2026-03-27 16:20",
    state: "CLEARED",
    packetStatus: "EXPORTED",
    riskSeverity: "LOW",
    note: "Cleared and archived with signed approval lineage and portable record snapshot.",
    collectiveRelated: false,
    transferContinuityCase: false,
  },
  {
    id: "DEAL-1024",
    athleteId: "ATH-22019",
    repId: "REP-102",
    counterparty: "Southeast Performance Labs",
    deadline: "2026-04-02",
    updatedAt: "2026-03-28 08:58",
    state: "IN_REVIEW",
    packetStatus: "DRAFTING",
    riskSeverity: "HIGH",
    note: "Transfer continuity case: school/advisor context changed and timing rationale is under review.",
    collectiveRelated: false,
    transferContinuityCase: true,
  },
];

export const demoCaseNarratives: Record<string, DemoCaseNarrative> = {
  "DEAL-1045": {
    headline: "Submission blocked: equity economics cannot be defended with current evidence.",
    whyFlagged:
      "The deal combines an equity kicker and affiliate payment routing, but includes no valuation basis, ownership chain, or control declaration.",
    whatHappensNext:
      "Collect valuation memo + control documents, then re-score readiness before any submission step.",
  },
  "DEAL-1034": {
    headline: "Ready now: evidence complete, approvals locked, and release path is clean.",
    whyFlagged:
      "No blockers remain. Required packet evidence, reviewer notes, and approvals are complete.",
    whatHappensNext:
      "Submit packet, archive the decision trail, and carry the record forward as portable athlete history.",
  },
};

export const demoContinuityAlerts = [
  {
    id: "REC-2201",
    athlete: "Malik Thompson",
    alert: "Transfer event recorded; carry forward packet evidence and advisor notes to the updated school context.",
    tone: "warning" as const,
    meta: "TRANSFER CONTINUITY / 1d ago",
  },
  {
    id: "REC-2202",
    athlete: "Arianna Cole",
    alert: "Attorney-managed case changed ownership routing; verify representation chain before next submission.",
    tone: "danger" as const,
    meta: "ATTORNEY ROUTING / today",
  },
  {
    id: "REC-2203",
    athlete: "Talia Brooks",
    alert: "Clean ready case available for immediate submission handoff.",
    tone: "info" as const,
    meta: "READY STATE / now",
  },
];

export const demoRecentApprovals = [
  {
    id: "APR-771",
    athlete: "Talia Brooks",
    action: "Packet approved for submission release",
    at: "2026-03-28 11:42",
  },
  {
    id: "APR-768",
    athlete: "Arianna Cole",
    action: "Counsel sign-off logged",
    at: "2026-03-28 10:18",
  },
  {
    id: "APR-764",
    athlete: "Jordan Reyes",
    action: "Final readiness confirmation recorded",
    at: "2026-03-28 09:36",
  },
];

export const demoRecentRevisions = [
  {
    id: "REV-913",
    athlete: "Malik Thompson",
    action: "Entity-control evidence requested",
    at: "2026-03-28 12:04",
  },
  {
    id: "REV-907",
    athlete: "Jordan Reyes",
    action: "Business-purpose narrative rewrite requested",
    at: "2026-03-28 11:27",
  },
  {
    id: "REV-901",
    athlete: "Arianna Cole",
    action: "Compensation appendix clarification requested",
    at: "2026-03-28 10:01",
  },
];

export const demoSpotlightCaseIds = {
  highTensionFlaggedCaseId: "DEAL-1045",
  cleanReadyCaseId: "DEAL-1034",
} as const;

export const demoNarrativeRoute = [
  { id: "dashboard", label: "Dashboard", href: "/dashboard" },
  { id: "intake", label: "Intake", href: "/dashboard/intake" },
  { id: "risk-review", label: "Risk Review", href: "/dashboard/risk-review" },
  { id: "evidence-packet", label: "Evidence Packet", href: "/dashboard/evidence-packet" },
  { id: "approvals", label: "Approvals", href: "/dashboard/approvals" },
  { id: "athlete-record", label: "Portable Athlete Record", href: "/dashboard/athlete-record" },
] as const;

function parseDateTime(value: string): Date {
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  return new Date(normalized);
}

export function formatDemoDate(value: string): string {
  return parseDateTime(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDemoTimestamp(value: string): string {
  const formatted = parseDateTime(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return formatted.replace(", ", " · ");
}

/** Product routing, not a legal eligibility engine. */
export const PROGRAM_LEVELS = [
  "NCAA_D1",
  "NCAA_D2",
  "NCAA_D3",
  "NAIA",
  "JUNIOR_COLLEGE",
  "HIGH_SCHOOL",
  "YOUTH",
  "OTHER",
] as const;
export const SUPPORTER_KINDS = ["ALUM", "BOOSTER", "EMPLOYER", "BUSINESS", "COMMUNITY"] as const;
export const OPPORTUNITY_KINDS = [
  "JOB",
  "INTERNSHIP",
  "MENTORSHIP",
  "PROGRAM_GIFT",
  "ENDORSEMENT",
  "APPEARANCE",
  "CONTENT",
  "LICENSING",
  "IN_KIND",
  "VOLUNTEER",
] as const;
export const AUDIENCES = [
  "ADULT_ALUMNI",
  "COLLEGE_ATHLETES",
  "PROGRAM",
  "MINORS_OR_PROSPECTS",
] as const;
export const STATUSES = ["DRAFT", "REVIEW", "NEEDS_INFO", "READY", "CLOSED"] as const;
export const ACTIVITY_KINDS = [
  "NOTE",
  "INTRODUCTION",
  "APPLICATION",
  "INTERVIEW",
  "PLACEMENT",
  "MENTOR_SESSION",
  "PLEDGE",
  "RECEIPT_RECORDED",
  "DELIVERED",
] as const;
export type OpportunityKind = (typeof OPPORTUNITY_KINDS)[number];
export type NetworkStatus = (typeof STATUSES)[number];
export type NetworkPermission = "read" | "manage" | "review";
export type Lane =
  | "Career & mentoring"
  | "Program giving"
  | "Brand partnerships"
  | "Resources & service";
export const KIND_LABELS: Record<OpportunityKind, string> = {
  JOB: "Job",
  INTERNSHIP: "Internship",
  MENTORSHIP: "Mentorship",
  PROGRAM_GIFT: "Program gift",
  ENDORSEMENT: "Endorsement",
  APPEARANCE: "Appearance",
  CONTENT: "Content campaign",
  LICENSING: "Licensing",
  IN_KIND: "Equipment or services",
  VOLUNTEER: "Volunteer support",
};
export const STATUS_LABELS: Record<NetworkStatus, string> = {
  DRAFT: "Draft",
  REVIEW: "In review",
  NEEDS_INFO: "Needs information",
  READY: "Ready to coordinate",
  CLOSED: "Closed",
};
export function isNilKind(kind: string): boolean {
  return ["ENDORSEMENT", "APPEARANCE", "CONTENT", "LICENSING"].includes(kind);
}
export function laneFor(kind: string): Lane {
  if (isNilKind(kind)) return "Brand partnerships";
  if (kind === "PROGRAM_GIFT") return "Program giving";
  if (["JOB", "INTERNSHIP", "MENTORSHIP"].includes(kind)) return "Career & mentoring";
  return "Resources & service";
}
export function nextStatuses(status: string): readonly NetworkStatus[] {
  const transitions: Record<string, NetworkStatus[]> = {
    DRAFT: ["REVIEW", "CLOSED"],
    REVIEW: ["NEEDS_INFO", "READY", "CLOSED"],
    NEEDS_INFO: ["REVIEW", "CLOSED"],
    READY: ["REVIEW", "CLOSED"],
    CLOSED: ["DRAFT"],
  };
  return transitions[status] ?? [];
}
export function checklistFor(kind: string): readonly string[] {
  if (isNilKind(kind))
    return [
      "Identify the paying business, commercial purpose, actual deliverables and rights.",
      "Record school relationships; the relevant authority determines payer association.",
      "Review compensation, disclosure requirements, conflicts and required external submissions.",
      "Confirm the athlete's permission before creating a draft agreement.",
    ];
  if (kind === "PROGRAM_GIFT")
    return [
      "Confirm the receiving institution or approved fund and its official giving destination.",
      "Record any restrictions and benefits the donor receives.",
      "Keep pledges separate from receipts; the recipient determines tax documentation.",
    ];
  if (kind === "JOB" || kind === "INTERNSHIP")
    return [
      "Verify the employer, actual work, supervisor, hours, location and compensation basis.",
      "Review wage, internship, work-authorization and school requirements where applicable.",
      "Record consent before sharing a resume or making an introduction.",
    ];
  return [
    "Specify the time, resources or services offered and who will receive them.",
    "Confirm program acceptance, qualifications and any institutional benefit restrictions.",
    "Record permission and completion evidence; review any promotion exchanged in return.",
  ];
}

export const LANE_KEYS = ["CAREER", "GIVING", "BRAND", "SERVICE"] as const;
export type LaneKey = (typeof LANE_KEYS)[number];
export const LANE_KINDS: Record<LaneKey, readonly OpportunityKind[]> = {
  CAREER: ["JOB", "INTERNSHIP", "MENTORSHIP"],
  GIVING: ["PROGRAM_GIFT"],
  BRAND: ["ENDORSEMENT", "APPEARANCE", "CONTENT", "LICENSING"],
  SERVICE: ["IN_KIND", "VOLUNTEER"],
};

import type { GuidancePathway, GuidanceProfile } from "@/modules/nil-guidance";

export interface StoredPathway {
  ageBand: "UNDER_18" | "EIGHTEEN_OR_OLDER" | "UNKNOWN";
  jurisdiction: string;
  pathway: "HIGH_SCHOOL" | "COLLEGE" | "TRANSFER" | "OTHER";
  governingBody: string;
  division: string;
  schoolName: string;
  desiredActivity: string;
  hasProposedDeal: boolean;
  parentInvolved: boolean;
  advisorInvolved: boolean;
  complianceReviewerInvolved: boolean;
}

export function toGuidanceProfile(stored: StoredPathway): GuidanceProfile {
  return {
    ageBand: stored.ageBand,
    jurisdiction: stored.jurisdiction,
    pathway: toGuidancePathway(stored),
    governingBody: stored.governingBody,
    division: stored.division,
    schoolName: stored.schoolName,
    desiredActivity: stored.desiredActivity,
    hasProposedDeal: stored.hasProposedDeal,
    parentInvolved: stored.parentInvolved,
    advisorInvolved: stored.advisorInvolved,
    complianceInvolved: stored.complianceReviewerInvolved,
  };
}

export function toGuidancePathway(stored: Pick<StoredPathway, "pathway" | "governingBody" | "division">): GuidancePathway {
  const body = stored.governingBody.toUpperCase();
  const division = stored.division.toUpperCase();
  if (stored.pathway === "HIGH_SCHOOL" || body.includes("CIF") || division.includes("HIGH")) {
    return "HIGH_SCHOOL";
  }
  if (body.includes("NAIA")) return "NAIA";
  if (body.includes("NJCAA") || body.includes("JUCO")) return "JUCO";
  if (division.includes("INTERNATIONAL") || body.includes("VISA")) return "INTERNATIONAL";
  if (stored.pathway === "TRANSFER") {
    if (division.includes("III") || division.includes("D3")) return "NCAA_DIII";
    if (/\b(II|D2)\b/.test(division) && !division.includes("III")) return "NCAA_DII";
    if (division.includes("D1") || division.includes("DI") || /\bI\b/.test(division)) return "TRANSFER_TO_DI";
    return "OTHER_UNKNOWN";
  }
  if (division.includes("III") || division.includes("D3")) return "NCAA_DIII";
  if (/\b(II|D2)\b/.test(division) && !division.includes("III")) return "NCAA_DII";
  if (division.includes("D1") || /\bDI\b/.test(division) || /\bI\b/.test(division)) return "NCAA_DI";
  return "OTHER_UNKNOWN";
}

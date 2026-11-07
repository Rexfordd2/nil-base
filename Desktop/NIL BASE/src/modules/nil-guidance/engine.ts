/**
 * Deterministic NIL pathway and deal checks.
 * No network calls and no model inference. Manual workflow does not depend on AI.
 */
import { ruleById, type RuleClassification, type RuleSource } from "./sources";

export type AgeBand = "UNDER_18" | "EIGHTEEN_OR_OLDER" | "UNKNOWN";

export type GuidancePathway =
  | "HIGH_SCHOOL"
  | "NCAA_DI"
  | "NCAA_DII"
  | "NCAA_DIII"
  | "NAIA"
  | "JUCO"
  | "TRANSFER_TO_DI"
  | "INTERNATIONAL"
  | "OTHER_UNKNOWN";

export type SchoolAffiliation = "unknown" | "none" | "uses_marks" | "nonprofit_appearance";
export type AssociatedEntityAnswer = "unknown" | "no" | "yes";

export interface GuidanceProfile {
  ageBand: AgeBand;
  jurisdiction: string;
  pathway: GuidancePathway;
  governingBody: string;
  division: string;
  schoolName: string;
  desiredActivity: string;
  hasProposedDeal: boolean;
  parentInvolved: boolean;
  advisorInvolved: boolean;
  complianceInvolved: boolean;
}

export interface DealTermsInput {
  counterpartyName: string;
  payerName: string;
  productOrService: string;
  audience: string;
  platform: string;
  cashAmount: number | null;
  noncashValue: number | null;
  contingentValue: number | null;
  paymentTiming: string;
  deliverables: string;
  timeCommitment: string;
  termLength: string;
  renewal: string;
  geographicScope: string;
  mediaUsage: string;
  exclusivity: string;
  contentOwnership: string;
  termination: string;
  imageRightsAfter: string;
  disputeResolution: string;
  representativeFeePercent: number | null;
  representativeConflictNoted: boolean;
  schoolAffiliation: SchoolAffiliation;
  businessPurpose: string;
  associatedEntity: AssociatedEntityAnswer;
  disclosurePlan: string;
  agreementDate: string | null;
  writtenTermsOnFile: boolean;
  guardianReview: "not_started" | "requested" | "complete" | "not_required";
  associatedDealsThisYear: number | null;
}

export interface GuidanceFinding {
  id: string;
  severity: "info" | "low" | "medium" | "high";
  title: string;
  detail: string;
  supportingField: string;
  classification: RuleClassification;
  source: RuleSource;
}

export interface ChecklistItem {
  id: string;
  owner: "athlete" | "parent" | "brand" | "representative" | "compliance" | "school";
  label: string;
  detail: string;
  done: boolean;
}

export interface ReportingAssessment {
  applies: boolean;
  headline: string;
  deadline: string | null;
  deadlineNote: string;
  totalValue: number | null;
  valueComplete: boolean;
  classification: RuleClassification;
  source: RuleSource;
}

export interface DealAnalysis {
  totalValue: number | null;
  valueComplete: boolean;
  completenessPercent: number;
  missing: Array<{ id: string; label: string; field: string }>;
  findings: GuidanceFinding[];
  checklist: ChecklistItem[];
  reporting: ReportingAssessment;
  disclosure: Array<{ id: string; label: string; done: boolean }>;
  rightsSummary: string[];
  disclaimer: string;
}

export const GUIDANCE_DISCLAIMER =
  "NIL Base explains published sources and missing fields. It does not clear eligibility, file with NIL Go, calculate tax, or decide that a contract is enforceable.";

const EMPTY_NUMBER = null;

export function blankDealTerms(): DealTermsInput {
  return {
    counterpartyName: "",
    payerName: "",
    productOrService: "",
    audience: "",
    platform: "",
    cashAmount: EMPTY_NUMBER,
    noncashValue: EMPTY_NUMBER,
    contingentValue: EMPTY_NUMBER,
    paymentTiming: "",
    deliverables: "",
    timeCommitment: "",
    termLength: "",
    renewal: "",
    geographicScope: "",
    mediaUsage: "",
    exclusivity: "",
    contentOwnership: "",
    termination: "",
    imageRightsAfter: "",
    disputeResolution: "",
    representativeFeePercent: EMPTY_NUMBER,
    representativeConflictNoted: false,
    schoolAffiliation: "unknown",
    businessPurpose: "",
    associatedEntity: "unknown",
    disclosurePlan: "",
    agreementDate: null,
    writtenTermsOnFile: false,
    guardianReview: "not_started",
    associatedDealsThisYear: null,
  };
}

export function compensationTotal(terms: Pick<DealTermsInput, "cashAmount" | "noncashValue" | "contingentValue">): {
  total: number | null;
  complete: boolean;
} {
  const parts = [terms.cashAmount, terms.noncashValue, terms.contingentValue];
  if (parts.some((part) => part === null || Number.isNaN(part))) {
    return { total: null, complete: false };
  }
  const total = parts.reduce<number>((sum, part) => sum + (part ?? 0), 0);
  return { total: roundMoney(total), complete: true };
}

export function addWeekdays(isoDate: string, weekdays: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  const cursor = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(cursor.getTime())) return null;
  let remaining = weekdays;
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return cursor.toISOString().slice(0, 10);
}

export function isDivisionIReportingPathway(pathway: GuidancePathway): boolean {
  return pathway === "NCAA_DI" || pathway === "TRANSFER_TO_DI";
}

export function assessReporting(profile: GuidanceProfile, terms: DealTermsInput): ReportingAssessment {
  const value = compensationTotal(terms);
  const diSource = ruleById("csc-nil-go-di-reporting");

  if (profile.pathway === "HIGH_SCHOOL") {
    const prospect = ruleById("ncaa-di-prospect-reporting");
    return {
      applies: false,
      headline: "No Division I NIL Go deadline is applied to this high-school scenario.",
      deadline: null,
      deadlineNote:
        "If this athlete later enrolls in Division I, deals of $600 or more since July 1, 2025, or since junior year, may need to be reported within 14 days of full-time classes or before the first Division I game. That is a future pathway, not a current high-school filing.",
      totalValue: value.total,
      valueComplete: value.complete,
      classification: prospect.classification,
      source: prospect,
    };
  }

  if (!isDivisionIReportingPathway(profile.pathway)) {
    const other = ruleById(
      profile.pathway === "NCAA_DII" || profile.pathway === "NCAA_DIII"
        ? "ncaa-d2-d3-reporting-not-di"
        : profile.pathway === "NAIA"
          ? "naia-nil"
          : "juco-nil-go-unknown",
    );
    return {
      applies: false,
      headline: "The Division I five-business-day NIL Go rule is not applied to this pathway.",
      deadline: null,
      deadlineNote: other.statement,
      totalValue: value.total,
      valueComplete: value.complete,
      classification: other.classification,
      source: other,
    };
  }

  if (!value.complete || value.total === null) {
    return {
      applies: true,
      headline: "A Division I reporting check is relevant, and the total value is incomplete.",
      deadline: null,
      deadlineNote:
        "Add cash, noncash, and contingent amounts. The CSC describes a $600 aggregate that includes contingencies and bonuses. NIL Base will not guess a missing number.",
      totalValue: null,
      valueComplete: false,
      classification: "interpretation_professional_review",
      source: diSource,
    };
  }

  if (value.total < 600) {
    return {
      applies: false,
      headline: "This single recorded total is under $600.",
      deadline: null,
      deadlineNote:
        "The published threshold is $600 or more in the aggregate, including smaller payments from the same payer. Another payment from this payer can change the result. NIL Base does not tell you to skip a school policy that asks for every deal.",
      totalValue: value.total,
      valueComplete: true,
      classification: diSource.classification,
      source: diSource,
    };
  }

  const deadline = terms.agreementDate ? addWeekdays(terms.agreementDate, 5) : null;
  return {
    applies: true,
    headline: "This Division I deal meets the published $600 reporting description.",
    deadline,
    deadlineNote: deadline
      ? `Internal weekday estimate: ${deadline}. This counts five weekdays after the agreement date and skips weekends only. It is not a NIL Go filing and it does not include holidays or the CSC's official counting method.`
      : "The five-business-day description cannot be dated until an agreement or payment-term date is entered.",
    totalValue: value.total,
    valueComplete: true,
    classification: "interpretation_professional_review",
    source: diSource,
  };
}

function filled(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function analyzeDeal(profile: GuidanceProfile, terms: DealTermsInput): DealAnalysis {
  const value = compensationTotal(terms);
  const reporting = assessReporting(profile, terms);
  const missing: DealAnalysis["missing"] = [];
  const findings: GuidanceFinding[] = [];

  const required: Array<[string, string, boolean]> = [
    ["counterparty", "Counterparty name", filled(terms.counterpartyName)],
    ["deliverables", "Specific deliverables", filled(terms.deliverables) && terms.deliverables.trim().length >= 12],
    ["compensation", "Cash, noncash, and contingent amounts", value.complete],
    ["payment-timing", "Payment timing", filled(terms.paymentTiming)],
    ["business-purpose", "Business purpose tied to a real product or service", filled(terms.businessPurpose) && filled(terms.productOrService)],
    ["term", "Length of the agreement", filled(terms.termLength)],
    ["usage", "How the content or image may be used", filled(terms.mediaUsage)],
    ["termination", "How the agreement ends", filled(terms.termination)],
    ["disclosure", "How an endorsement will be disclosed", filled(terms.disclosurePlan)],
    ["school-affiliation", "Whether school marks or affiliation are used", terms.schoolAffiliation !== "unknown"],
  ];

  if (profile.ageBand === "UNDER_18" || profile.ageBand === "UNKNOWN") {
    required.push([
      "guardian",
      "Parent or guardian review",
      terms.guardianReview === "complete" || terms.guardianReview === "not_required",
    ]);
  }

  if (isDivisionIReportingPathway(profile.pathway)) {
    required.push(
      ["written-terms", "Written terms for a possible NIL Go packet", terms.writtenTermsOnFile],
      ["associated", "Associated-entity answer", terms.associatedEntity !== "unknown"],
      ["agreement-date", "Agreement or payment-term date", filled(terms.agreementDate)],
    );
  }

  for (const [id, label, ok] of required) {
    if (!ok) missing.push({ id, label, field: id });
  }

  if (profile.pathway === "HIGH_SCHOOL" && profile.jurisdiction.toUpperCase() === "CA" && terms.schoolAffiliation === "uses_marks") {
    findings.push(finding("school-marks", "high", "School identity is in a commercial activity", "The CIF Southern Section 2026-27 workshop says the athlete may use their own name, image, and likeness, but not the school's uniform, insignia, or identifying background.", "schoolAffiliation", "cif-ss-no-school-marks"));
  }

  if (profile.pathway === "HIGH_SCHOOL" && terms.schoolAffiliation === "unknown") {
    findings.push(finding("school-unknown", "medium", "School affiliation is still unknown", "Ask whether the photos, captions, or appearance mention the school, team, league, or section. Do not assume a local apparel deal is clear because the brand is local.", "schoolAffiliation", "cif-ss-no-school-marks"));
  }

  if (profile.ageBand === "UNKNOWN") {
    findings.push(finding("age-unknown", "high", "Age is unknown, so guardian authority is not assumed", "NIL Base will not treat a missing age as adult consent or as valid parent consent.", "ageBand", "minors-and-agents"));
  } else if (profile.ageBand === "UNDER_18" && terms.guardianReview !== "complete") {
    findings.push(finding("guardian-open", "high", "A parent or guardian still needs to review this", "The athlete is under 18. A contact record is not permission to sign, and state contract rules vary.", "guardianReview", "minors-and-agents"));
  }

  if (!filled(terms.businessPurpose) || !filled(terms.deliverables)) {
    findings.push(finding("purpose-gap", "high", "The commercial purpose or the work is not specific", "Published Division I guidance rejects pay with no promotional activity and rejects warehoused NIL rights. Other pathways still need a readable description before anyone relies on the deal.", "businessPurpose", "ncaa-nil-definition"));
  }

  if (terms.associatedEntity === "yes" && terms.deliverables.trim().length < 24) {
    findings.push(finding("activation-gap", "high", "An associated payer needs a specific activation", "The CSC says buying NIL rights without explaining how they will be used may not satisfy the associated-entity rule. This is a flag, not a NIL Go decision.", "deliverables", "csc-associated-and-vbp"));
  }

  if (isDivisionIReportingPathway(profile.pathway) && terms.associatedEntity === "unknown") {
    findings.push(finding("associated-unknown", "medium", "Associated status is not answered", "NIL Go looks at whether the sponsor or facilitator supports the school, creates NIL only for that school, or was asked to help recruit or retain athletes. NIL Base cannot decide that from a brand name.", "associatedEntity", "csc-associated-and-vbp"));
  }

  if (
    isDivisionIReportingPathway(profile.pathway) &&
    value.complete &&
    value.total !== null &&
    value.total >= 600 &&
    value.total <= 15000 &&
    terms.associatedEntity === "yes" &&
    (terms.associatedDealsThisYear === null || terms.associatedDealsThisYear >= 50000)
  ) {
    findings.push(finding(
      "roc-review",
      "medium",
      "Range-of-compensation review may matter, and NIL Base will not price it",
      terms.associatedDealsThisYear === null
        ? "As of July 2026, the CSC says deals from $600 to $15,000 skip range review until associated deals in the academic year reach $50,000. That year-to-date total is missing, so the exception is not confirmed. NIL Base does not invent a market rate."
        : "The recorded associated total has reached $50,000. The CSC describes range-of-compensation review. NIL Base does not invent a market rate or predict the result.",
      "associatedDealsThisYear",
      "csc-associated-and-vbp",
    ));
  }

  if (!filled(terms.disclosurePlan)) {
    findings.push(finding("disclosure-missing", "medium", "The endorsement disclosure is not described", "16 CFR 255.5 requires a clear and conspicuous disclosure when a material connection, such as pay or free product, would not be obvious. A blank plan is a missing field, not a finding that a future post will violate the rule.", "disclosurePlan", "ftc-endorsement-255-5"));
  }

  if (!filled(terms.termination) || !filled(terms.imageRightsAfter)) {
    findings.push(finding("end-rights", "medium", "End-of-deal image rights are incomplete", "The file does not say what happens to posted content, payment already received, or the brand's right to keep using images after the term.", "imageRightsAfter", "nil-base-not-an-approver"));
  }

  if (terms.representativeFeePercent !== null && !terms.representativeConflictNoted) {
    findings.push(finding("rep-fee", "low", "A representative fee is present without a conflict note", "Record who the representative works for and whether they are also paid by the brand. This is a recordkeeping prompt, not an agent-registration determination.", "representativeFeePercent", "minors-and-agents"));
  }

  if (profile.pathway === "INTERNATIONAL") {
    findings.push(finding("visa", "high", "Immigration limits are fact-specific", "NAIA's public guidance tells international athletes to consult the campus international office or counsel before U.S. NIL monetization. NIL Base does not interpret a visa.", "pathway", "naia-nil"));
  }

  if (profile.pathway === "NCAA_DII" || profile.pathway === "NCAA_DIII") {
    findings.push(finding("not-di", "info", "Division I NIL Go timing is not used here", "Use the school's or conference's own disclosure rule. The 2026-27 Division II summary still prohibits pay-for-play and improper inducements.", "pathway", profile.pathway === "NCAA_DII" ? "ncaa-d2-summary-2026-27" : "ncaa-d2-d3-reporting-not-di"));
  }

  const checklist = buildChecklist(profile, terms, missing);
  const completenessPercent = Math.round(((required.length - missing.length) / required.length) * 100);

  return {
    totalValue: value.total,
    valueComplete: value.complete,
    completenessPercent,
    missing,
    findings,
    checklist,
    reporting,
    disclosure: [
      { id: "connection", label: "State that the post or appearance is paid, gifted, or otherwise sponsored", done: filled(terms.disclosurePlan) },
      { id: "clear", label: "Put the disclosure where the audience will see or hear it, not only in a profile bio", done: /caption|spoken|on-screen|in the post/i.test(terms.disclosurePlan) },
      { id: "honest", label: "Limit performance claims to the athlete's actual experience", done: filled(terms.productOrService) },
    ],
    rightsSummary: rightsFor(profile),
    disclaimer: GUIDANCE_DISCLAIMER,
  };
}

function finding(
  id: string,
  severity: GuidanceFinding["severity"],
  title: string,
  detail: string,
  supportingField: string,
  sourceId: string,
): GuidanceFinding {
  const source = ruleById(sourceId);
  return { id, severity, title, detail, supportingField, classification: source.classification, source };
}

function buildChecklist(profile: GuidanceProfile, terms: DealTermsInput, missing: DealAnalysis["missing"]): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const missingIds = new Set(missing.map((item) => item.id));

  if (missingIds.has("deliverables") || missingIds.has("business-purpose")) {
    items.push({
      id: "ask-brand",
      owner: "athlete",
      label: "Ask the brand for the exact work and the product being promoted",
      detail: "Request the posts, appearances, dates, and the product or service a customer can actually buy.",
      done: false,
    });
  }
  if (missingIds.has("school-affiliation") || (profile.pathway === "HIGH_SCHOOL" && terms.schoolAffiliation !== "none")) {
    items.push({
      id: "ask-school",
      owner: "school",
      label: "Ask the school athletic director before any school name, uniform, or facility appears",
      detail: "Bring the draft caption and photos. NIL Base cannot approve school affiliation.",
      done: terms.schoolAffiliation === "none",
    });
  }
  if (profile.ageBand !== "EIGHTEEN_OR_OLDER") {
    items.push({
      id: "guardian-review",
      owner: "parent",
      label: "Parent or guardian reviews the offer before anyone agrees",
      detail: "Unknown age is not consent. A parent view shows the open questions and does not unlock an adult athlete's private record by default.",
      done: terms.guardianReview === "complete",
    });
  }
  if (missingIds.has("termination") || missingIds.has("usage")) {
    items.push({
      id: "contract-advice",
      owner: "representative",
      label: "Ask a lawyer to review rights, termination, and fees",
      detail: "NIL Base can show the blank fields. It cannot say the agreement is enforceable.",
      done: false,
    });
  }
  if (isDivisionIReportingPathway(profile.pathway)) {
    items.push({
      id: "nil-go-packet",
      owner: "compliance",
      label: "Prepare the internal NIL Go checklist without filing it here",
      detail: "Collect the sponsor, obligations, dates, compensation, and written terms. An authorized person files in NIL Go. Record the official reference only after that happens.",
      done: terms.writtenTermsOnFile && filled(terms.agreementDate) && !missingIds.has("compensation"),
    });
  }
  items.push({
    id: "keep-pay-record",
    owner: "athlete",
    label: "Keep a record of anything received, including product",
    detail: "The IRS says cash, property, and services can be NIL income even when no form arrives. This checklist is not tax advice.",
    done: false,
  });
  items.push({
    id: "keep-proof",
    owner: "brand",
    label: "Save proof when a deliverable is posted or performed",
    detail: "A screenshot, link, or appearance note belongs in the evidence packet.",
    done: false,
  });
  return items;
}

export function rightsFor(profile: GuidanceProfile): string[] {
  const lines = [
    "NIL means being paid for the use of your name, image, or likeness, such as a post, appearance, camp, or endorsement.",
    "A readable deal names the work, the pay, the dates, and what the other side may do with the content.",
    "Pay for enrolling, playing, or athletic achievement is a different issue from a commercial endorsement. Ask the school before treating them as the same thing.",
    "Changing schools can change which office and which rule apply. A high-school permission is not a later college clearance.",
    "School names, uniforms, and facilities can create a separate permission problem even when a personal endorsement is allowed.",
    "A lawyer, tax professional, or school compliance office is the right next person when money, a minor, immigration status, or eligibility is involved.",
  ];
  if (profile.pathway === "HIGH_SCHOOL" && profile.jurisdiction.toUpperCase() === "CA") {
    lines.unshift("California high-school path: CIF Southern Section tells athletes they may use their own identity and not the school's. Confirm the athlete's own section and school policy.");
  }
  if (isDivisionIReportingPathway(profile.pathway)) {
    lines.unshift("NCAA Division I path: third-party deals of $600 or more are described as NIL Go reports. NIL Base can prepare the checklist. It cannot submit or clear the deal.");
  }
  if (profile.pathway === "NCAA_DII" || profile.pathway === "NCAA_DIII" || profile.pathway === "NAIA" || profile.pathway === "JUCO") {
    lines.unshift("This pathway does not inherit the Division I NIL Go deadline. Use that association's rule and the school's own instructions.");
  }
  return lines;
}

export interface OfficialClearanceInput {
  outcome: "NOT_RECORDED" | "REPORTED_EXTERNALLY" | "EXTERNAL_REVISION_REQUESTED" | "OFFICIALLY_CLEARED_VERIFIED" | "NOT_CLEARED";
  submissionReference: string;
  evidenceNote: string;
  verifierAttestation: boolean;
}

export function assessOfficialClearance(input: OfficialClearanceInput): { allowed: boolean; reason: string } {
  const reference = input.submissionReference.trim();
  const note = input.evidenceNote.trim();
  if (input.outcome === "NOT_RECORDED") {
    return { allowed: true, reason: "The official outcome stays unrecorded." };
  }
  if (input.outcome === "OFFICIALLY_CLEARED_VERIFIED") {
    if (reference.length < 4) {
      return { allowed: false, reason: "Officially cleared requires an external submission reference supplied by an authorized user." };
    }
    if (note.length < 20) {
      return { allowed: false, reason: "Officially cleared requires a note describing the official evidence that was reviewed." };
    }
    if (!input.verifierAttestation) {
      return { allowed: false, reason: "An authorized reviewer must attest that they reviewed the official evidence." };
    }
    return { allowed: true, reason: "Recorded as officially cleared from evidence the organization verified. This is not a NIL Go action by NIL Base." };
  }
  if (input.outcome === "REPORTED_EXTERNALLY" && reference.length < 4) {
    return { allowed: false, reason: "Reported externally requires the reference the authorized user received." };
  }
  if ((input.outcome === "NOT_CLEARED" || input.outcome === "EXTERNAL_REVISION_REQUESTED") && note.length < 12) {
    return { allowed: false, reason: "Record what the official reviewer asked for or why it was not cleared." };
  }
  return { allowed: true, reason: "The official outcome can be recorded separately from internal workflow status." };
}

export type GuardianAccessScope = "NONE" | "MINOR_GUARDIAN" | "ADULT_EXPLICIT";

export function evaluateGuardianAccess(input: {
  guardianUserId: string | null;
  requestingUserId: string;
  portalAuthorized: boolean;
  accessScope: GuardianAccessScope;
  athleteDateOfBirth: Date | null;
  asOf: Date;
}): { allowed: boolean; reason: string } {
  if (!input.guardianUserId || input.guardianUserId !== input.requestingUserId) {
    return { allowed: false, reason: "This guardian login is not linked to the athlete." };
  }
  if (!input.portalAuthorized || input.accessScope === "NONE") {
    return { allowed: false, reason: "A guardian contact is not access. An authorized scope is required." };
  }
  if (!input.athleteDateOfBirth) {
    return { allowed: false, reason: "Date of birth is missing, so NIL Base will not treat guardian authority as valid consent." };
  }
  const adult = isAdult(input.athleteDateOfBirth, input.asOf);
  if (adult && input.accessScope === "ADULT_EXPLICIT") {
    return { allowed: true, reason: "The adult athlete has an explicit guardian authorization on file." };
  }
  if (!adult && input.accessScope === "MINOR_GUARDIAN") {
    return { allowed: true, reason: "The athlete is under 18 and this guardian has the minor-guardian scope." };
  }
  if (adult) {
    return { allowed: false, reason: "A minor-guardian scope does not open an adult athlete's record." };
  }
  return { allowed: false, reason: "An adult authorization does not replace the minor-guardian scope." };
}

function isAdult(dateOfBirth: Date, asOf: Date): boolean {
  const eighteenth = new Date(Date.UTC(dateOfBirth.getUTCFullYear() + 18, dateOfBirth.getUTCMonth(), dateOfBirth.getUTCDate()));
  return asOf.getTime() >= eighteenth.getTime();
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export const INTERNAL_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  REVIEW: "Internal review",
  NEEDS_INFO: "Needs information",
  READY: "Internally ready",
  SUBMITTED: "Marked reported externally — not an official decision",
  REVISED: "Revision in progress",
  CLOSED: "Closed",
};

export const OFFICIAL_OUTCOME_LABELS: Record<OfficialClearanceInput["outcome"], string> = {
  NOT_RECORDED: "Official outcome not recorded",
  REPORTED_EXTERNALLY: "Reported externally",
  EXTERNAL_REVISION_REQUESTED: "External revision requested",
  OFFICIALLY_CLEARED_VERIFIED: "Officially cleared, verified by your organization",
  NOT_CLEARED: "Not cleared",
};

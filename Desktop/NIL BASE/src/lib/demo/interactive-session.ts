/**
 * Browser-scoped demo session. It never accepts an organization id or a live record id.
 */
import {
  analyzeDeal,
  assessOfficialClearance,
  blankDealTerms,
  type DealAnalysis,
  type DealTermsInput,
  type GuidanceProfile,
} from "@/modules/nil-guidance";

export const DEMO_STORAGE_KEY = "nilbase.simulated-demo.v1";
export const DEMO_BANNER = "SIMULATED DEMO — NO REAL DEALS OR OFFICIAL APPROVALS";

export type DemoScenarioId = "ca-high-school" | "ncaa-di" | "brand-review";
export type DemoRole = "athlete" | "parent" | "brand" | "representative" | "compliance";
export type DemoWorkflowStatus =
  | "draft"
  | "internal_review"
  | "needs_information"
  | "internally_ready"
  | "reported_externally"
  | "external_revision_requested"
  | "officially_cleared_verified"
  | "not_cleared"
  | "fulfillment"
  | "closed";

export interface DemoEvent {
  id: string;
  at: string;
  actor: DemoRole;
  label: string;
  detail: string;
}

export interface DemoDeliverable {
  id: string;
  title: string;
  state: "pending" | "complete";
  proof: string;
}

export interface DemoPayment {
  id: string;
  label: string;
  amount: number;
  kind: "cash" | "product" | "service";
  taxNote: string;
}

export interface DemoEvidence {
  id: string;
  title: string;
  detail: string;
}

export interface DemoScenarioState {
  id: DemoScenarioId;
  role: DemoRole;
  profile: GuidanceProfile;
  terms: DealTermsInput;
  workflowStatus: DemoWorkflowStatus;
  people: Array<{ name: string; role: string }>;
  narrative: string;
  deliverables: DemoDeliverable[];
  payments: DemoPayment[];
  evidence: DemoEvidence[];
  events: DemoEvent[];
  revisionNote: string;
  responseNote: string;
  officialReference: string;
  officialEvidenceNote: string;
  officialAttestation: boolean;
  packetGeneratedAt: string | null;
}

export interface DemoBundle {
  version: 1;
  activeScenarioId: DemoScenarioId;
  scenarios: Record<DemoScenarioId, DemoScenarioState>;
}

export interface DemoAction {
  type:
    | "select-scenario"
    | "select-role"
    | "update-terms"
    | "request-revision"
    | "respond-revision"
    | "advance"
    | "toggle-deliverable"
    | "add-proof"
    | "record-payment"
    | "set-official"
    | "generate-packet"
    | "reset";
  scenarioId?: DemoScenarioId;
  role?: DemoRole;
  terms?: Partial<DealTermsInput>;
  note?: string;
  status?: DemoWorkflowStatus;
  deliverableId?: string;
  proof?: string;
  payment?: Omit<DemoPayment, "id">;
  officialReference?: string;
  officialEvidenceNote?: string;
  officialAttestation?: boolean;
  officialOutcome?: "REPORTED_EXTERNALLY" | "EXTERNAL_REVISION_REQUESTED" | "OFFICIALLY_CLEARED_VERIFIED" | "NOT_CLEARED";
}

const WORKFLOW_LABEL: Record<DemoWorkflowStatus, string> = {
  draft: "Draft",
  internal_review: "Internal review",
  needs_information: "Needs information",
  internally_ready: "Internally ready",
  reported_externally: "Reported externally",
  external_revision_requested: "External revision requested",
  officially_cleared_verified: "Officially cleared, verified",
  not_cleared: "Not cleared",
  fulfillment: "Fulfillment",
  closed: "Closed",
};

export function workflowLabel(status: DemoWorkflowStatus): string {
  return WORKFLOW_LABEL[status];
}

export function createInitialBundle(): DemoBundle {
  return {
    version: 1,
    activeScenarioId: "ca-high-school",
    scenarios: {
      "ca-high-school": highSchoolScenario(),
      "ncaa-di": divisionOneScenario(),
      "brand-review": brandScenario(),
    },
  };
}

export function activeScenario(bundle: DemoBundle): DemoScenarioState {
  return bundle.scenarios[bundle.activeScenarioId];
}

export function reduceDemo(bundle: DemoBundle, action: DemoAction, now = "2026-11-07T18:00:00.000Z"): DemoBundle {
  if (action.type === "select-scenario" && action.scenarioId) {
    return { ...bundle, activeScenarioId: action.scenarioId };
  }
  if (action.type === "reset" && action.scenarioId) {
    const fresh = createInitialBundle().scenarios[action.scenarioId];
    return {
      ...bundle,
      activeScenarioId: action.scenarioId,
      scenarios: { ...bundle.scenarios, [action.scenarioId]: fresh },
    };
  }
  if (action.type === "reset") {
    const fresh = createInitialBundle();
    fresh.activeScenarioId = bundle.activeScenarioId;
    return fresh;
  }

  const current = activeScenario(bundle);
  const next = reduceScenario(current, action, now);
  return {
    ...bundle,
    scenarios: { ...bundle.scenarios, [current.id]: next },
  };
}

function reduceScenario(state: DemoScenarioState, action: DemoAction, now: string): DemoScenarioState {
  switch (action.type) {
    case "select-role":
      return action.role ? { ...state, role: action.role } : state;
    case "update-terms":
      return {
        ...state,
        terms: { ...state.terms, ...action.terms },
      };
    case "request-revision": {
      const note = action.note?.trim() || "Please add the missing commercial terms before this review can continue.";
      return {
        ...state,
        workflowStatus: "needs_information",
        revisionNote: note,
        events: prepend(state, now, "compliance", "Revision requested", note),
      };
    }
    case "respond-revision": {
      const note = action.note?.trim() || "";
      if (!note) return state;
      return {
        ...state,
        workflowStatus: "internal_review",
        responseNote: note,
        evidence: [
          { id: `evidence-${state.evidence.length + 1}`, title: "Response to revision", detail: note },
          ...state.evidence,
        ],
        events: prepend(state, now, state.role, "Revision response added", note),
      };
    }
    case "advance":
      return advance(state, action.status, now);
    case "toggle-deliverable":
      return {
        ...state,
        deliverables: state.deliverables.map((item) =>
          item.id === action.deliverableId
            ? { ...item, state: item.state === "complete" ? "pending" : "complete" }
            : item,
        ),
        events: prepend(state, now, state.role, "Deliverable updated", action.deliverableId ?? "deliverable"),
      };
    case "add-proof": {
      const proof = action.proof?.trim() ?? "";
      if (!proof || !action.deliverableId) return state;
      return {
        ...state,
        deliverables: state.deliverables.map((item) =>
          item.id === action.deliverableId ? { ...item, proof, state: "complete" } : item,
        ),
        evidence: [{ id: `proof-${state.evidence.length + 1}`, title: "Deliverable proof", detail: proof }, ...state.evidence],
        events: prepend(state, now, state.role, "Proof added", proof),
      };
    }
    case "record-payment": {
      if (!action.payment) return state;
      const payment = { ...action.payment, id: `pay-${state.payments.length + 1}` };
      return {
        ...state,
        payments: [...state.payments, payment],
        events: prepend(state, now, state.role, "Mock payment recorded", payment.label),
      };
    }
    case "set-official": {
      const outcome = action.officialOutcome ?? "REPORTED_EXTERNALLY";
      const decision = assessOfficialClearance({
        outcome,
        submissionReference: action.officialReference ?? state.officialReference,
        evidenceNote: action.officialEvidenceNote ?? state.officialEvidenceNote,
        verifierAttestation: action.officialAttestation ?? state.officialAttestation,
      });
      if (!decision.allowed) {
        return {
          ...state,
          officialReference: action.officialReference ?? state.officialReference,
          officialEvidenceNote: action.officialEvidenceNote ?? state.officialEvidenceNote,
          officialAttestation: action.officialAttestation ?? state.officialAttestation,
          events: prepend(state, now, "compliance", "Official outcome blocked", decision.reason),
        };
      }
      const status = officialToWorkflow(outcome);
      return {
        ...state,
        workflowStatus: status,
        officialReference: action.officialReference ?? state.officialReference,
        officialEvidenceNote: action.officialEvidenceNote ?? state.officialEvidenceNote,
        officialAttestation: action.officialAttestation ?? state.officialAttestation,
        events: prepend(state, now, "compliance", "Simulated official outcome recorded", decision.reason),
      };
    }
    case "generate-packet":
      return {
        ...state,
        packetGeneratedAt: now,
        events: prepend(state, now, state.role, "Evidence packet generated", "Simulated packet only."),
      };
    default:
      return state;
  }
}

function advance(state: DemoScenarioState, status: DemoWorkflowStatus | undefined, now: string): DemoScenarioState {
  if (!status) return state;
  const allowed: Record<DemoWorkflowStatus, DemoWorkflowStatus[]> = {
    draft: ["internal_review"],
    internal_review: ["needs_information", "internally_ready"],
    needs_information: ["internal_review"],
    internally_ready: ["reported_externally", "fulfillment"],
    reported_externally: ["external_revision_requested", "fulfillment", "closed"],
    external_revision_requested: ["internal_review"],
    officially_cleared_verified: ["fulfillment", "closed"],
    not_cleared: ["closed", "internal_review"],
    fulfillment: ["closed"],
    closed: [],
  };
  if (!allowed[state.workflowStatus].includes(status)) return state;
  if ((status === "officially_cleared_verified" || status === "reported_externally") && state.officialReference.trim().length < 4) {
    return {
      ...state,
      events: prepend(state, now, state.role, "Status change blocked", "An external report status needs a reference. Internal readiness is not official clearance."),
    };
  }
  return {
    ...state,
    workflowStatus: status,
    events: prepend(state, now, state.role, "Workflow updated", workflowLabel(status)),
  };
}

function officialToWorkflow(outcome: NonNullable<DemoAction["officialOutcome"]>): DemoWorkflowStatus {
  if (outcome === "OFFICIALLY_CLEARED_VERIFIED") return "officially_cleared_verified";
  if (outcome === "NOT_CLEARED") return "not_cleared";
  if (outcome === "EXTERNAL_REVISION_REQUESTED") return "external_revision_requested";
  return "reported_externally";
}

function prepend(state: DemoScenarioState, at: string, actor: DemoRole, label: string, detail: string): DemoEvent[] {
  return [{ id: `evt-${state.events.length + 1}-${label.length}`, at, actor, label, detail }, ...state.events];
}

export function analysisFor(state: DemoScenarioState): DealAnalysis {
  return analyzeDeal(state.profile, state.terms);
}

export function tasksForRole(state: DemoScenarioState, analysis: DealAnalysis) {
  return analysis.checklist.filter((item) => item.owner === state.role || state.role === "compliance");
}

export function evidencePacket(state: DemoScenarioState, analysis: DealAnalysis) {
  return {
    label: DEMO_BANNER,
    scenario: state.id,
    people: state.people,
    workflowStatus: workflowLabel(state.workflowStatus),
    officialReference: state.officialReference || "none recorded",
    completenessPercent: analysis.completenessPercent,
    missing: analysis.missing.map((item) => item.label),
    findings: analysis.findings.map((item) => ({
      title: item.title,
      field: item.supportingField,
      source: item.source.url,
      classification: item.classification,
    })),
    checklist: analysis.checklist,
    deliverables: state.deliverables,
    payments: state.payments,
    evidence: state.evidence,
    events: state.events,
    generatedAt: state.packetGeneratedAt,
    disclaimer: analysis.disclaimer,
  };
}

function highSchoolScenario(): DemoScenarioState {
  const terms = blankDealTerms();
  terms.counterpartyName = "Harbor Thread";
  terms.payerName = "Harbor Thread";
  terms.productOrService = "Local apparel";
  terms.cashAmount = null;
  terms.noncashValue = 180;
  terms.contingentValue = null;
  terms.deliverables = "A few photos";
  terms.schoolAffiliation = "unknown";
  terms.guardianReview = "requested";
  terms.disclosurePlan = "";
  return {
    id: "ca-high-school",
    role: "athlete",
    profile: {
      ageBand: "UNDER_18",
      jurisdiction: "CA",
      pathway: "HIGH_SCHOOL",
      governingBody: "CIF",
      division: "High school",
      schoolName: "Bayshore High School (fictional)",
      desiredActivity: "Local apparel sponsorship",
      hasProposedDeal: true,
      parentInvolved: true,
      advisorInvolved: false,
      complianceInvolved: false,
    },
    terms,
    workflowStatus: "draft",
    people: [
      { name: "Maya Chen", role: "Fictional athlete, 16" },
      { name: "Jordan Chen", role: "Fictional parent" },
      { name: "Harbor Thread", role: "Fictional local apparel brand" },
    ],
    narrative:
      "Maya is interested in a local apparel sponsorship. Jordan is helping her decide. Nothing has been signed. The school has not reviewed the photos.",
    deliverables: [{ id: "photos", title: "Two apparel photos with no school marks", state: "pending", proof: "" }],
    payments: [],
    evidence: [{ id: "offer", title: "Offer note", detail: "Harbor Thread offered product and said cash could be discussed later." }],
    events: [
      {
        id: "evt-start-a",
        at: "2026-11-07T15:00:00.000Z",
        actor: "athlete",
        label: "Scenario opened",
        detail: "Fictional California high-school offer. No account and no school filing.",
      },
    ],
    revisionNote: "",
    responseNote: "",
    officialReference: "",
    officialEvidenceNote: "",
    officialAttestation: false,
    packetGeneratedAt: null,
  };
}

function divisionOneScenario(): DemoScenarioState {
  const terms = blankDealTerms();
  terms.counterpartyName = "Lumen Hydration";
  terms.payerName = "Lumen Hydration";
  terms.productOrService = "Ready-to-drink hydration beverage sold in stores";
  terms.audience = "College sports fans in the Bay Area";
  terms.platform = "Instagram and one campus-area appearance";
  terms.cashAmount = 8000;
  terms.noncashValue = 400;
  terms.contingentValue = 2000;
  terms.paymentTiming = "Half on signing, half after the posts";
  terms.deliverables = "Two Instagram posts and one appearance, details still vague";
  terms.termLength = "Three months";
  terms.agreementDate = "2026-11-02";
  terms.businessPurpose = "";
  terms.associatedEntity = "unknown";
  terms.writtenTermsOnFile = false;
  terms.schoolAffiliation = "unknown";
  terms.disclosurePlan = "Paid partnership in the caption";
  terms.guardianReview = "not_required";
  return {
    id: "ncaa-di",
    role: "athlete",
    profile: {
      ageBand: "EIGHTEEN_OR_OLDER",
      jurisdiction: "CA",
      pathway: "NCAA_DI",
      governingBody: "NCAA",
      division: "Division I",
      schoolName: "North Harbor University (fictional)",
      desiredActivity: "Third-party beverage endorsement",
      hasProposedDeal: true,
      parentInvolved: false,
      advisorInvolved: true,
      complianceInvolved: true,
    },
    terms,
    workflowStatus: "internal_review",
    people: [
      { name: "Alex Rivera", role: "Fictional Division I athlete" },
      { name: "Lumen Hydration", role: "Fictional third-party brand" },
      { name: "North Harbor compliance", role: "Fictional campus reviewer" },
    ],
    narrative:
      "Alex received a third-party endorsement. Cash, product, and a contingent bonus are all part of the value. NIL Base prepares an internal checklist. It does not file NIL Go.",
    deliverables: [
      { id: "posts", title: "Two Instagram posts", state: "pending", proof: "" },
      { id: "appearance", title: "One store appearance", state: "pending", proof: "" },
    ],
    payments: [],
    evidence: [{ id: "email", title: "Offer email", detail: "Lumen Hydration described $8,000 cash, $400 of product, and a $2,000 appearance bonus." }],
    events: [
      {
        id: "evt-start-b",
        at: "2026-11-07T15:05:00.000Z",
        actor: "athlete",
        label: "Scenario opened",
        detail: "Fictional Division I endorsement dated 2026-11-02.",
      },
    ],
    revisionNote: "",
    responseNote: "",
    officialReference: "",
    officialEvidenceNote: "",
    officialAttestation: false,
    packetGeneratedAt: null,
  };
}

function brandScenario(): DemoScenarioState {
  const terms = blankDealTerms();
  terms.counterpartyName = "Fieldnote Studio";
  terms.payerName = "Fieldnote Studio";
  terms.productOrService = "Notebooks sold online";
  terms.audience = "Students who follow the athlete's study posts";
  terms.platform = "TikTok";
  terms.cashAmount = 1500;
  terms.noncashValue = 60;
  terms.contingentValue = 0;
  terms.paymentTiming = "After the post is approved";
  terms.deliverables = "One 30-second TikTok showing the notebook in use";
  terms.timeCommitment = "Two hours including revisions";
  terms.termLength = "30 days";
  terms.renewal = "No automatic renewal";
  terms.geographicScope = "United States";
  terms.mediaUsage = "Brand may repost the TikTok for 30 days";
  terms.exclusivity = "No other notebook brand during the 30 days";
  terms.contentOwnership = "Athlete keeps the account; brand gets a 30-day license";
  terms.termination = "Either side can stop with 7 days notice";
  terms.imageRightsAfter = "Brand stops using the video after day 30";
  terms.disputeResolution = "Mediation before any court filing";
  terms.representativeFeePercent = 15;
  terms.representativeConflictNoted = false;
  terms.businessPurpose = "Promote notebooks that are sold to the public";
  terms.schoolAffiliation = "none";
  terms.associatedEntity = "no";
  terms.disclosurePlan = "";
  terms.agreementDate = "2026-11-06";
  terms.writtenTermsOnFile = true;
  terms.guardianReview = "not_required";
  return {
    id: "brand-review",
    role: "brand",
    profile: {
      ageBand: "EIGHTEEN_OR_OLDER",
      jurisdiction: "CA",
      pathway: "NCAA_DI",
      governingBody: "NCAA",
      division: "Division I",
      schoolName: "North Harbor University (fictional)",
      desiredActivity: "Creator campaign",
      hasProposedDeal: true,
      parentInvolved: false,
      advisorInvolved: true,
      complianceInvolved: true,
    },
    terms,
    workflowStatus: "internal_review",
    people: [
      { name: "Fieldnote Studio", role: "Fictional brand" },
      { name: "Riley Cho", role: "Fictional representative" },
      { name: "Sam Ortega", role: "Fictional athlete" },
      { name: "Avery Patel", role: "Fictional compliance reviewer" },
    ],
    narrative:
      "The brand drafted a campaign, the representative added terms, and the athlete is reading the obligations. Compliance can send it back for a missing disclosure. Nothing here is filed or paid.",
    deliverables: [{ id: "tiktok", title: "One 30-second TikTok", state: "pending", proof: "" }],
    payments: [],
    evidence: [{ id: "brief", title: "Campaign brief", detail: "Fieldnote Studio wants one TikTok and a 30-day repost right." }],
    events: [
      {
        id: "evt-start-c",
        at: "2026-11-07T15:10:00.000Z",
        actor: "brand",
        label: "Campaign brief created",
        detail: "Fictional brief only.",
      },
    ],
    revisionNote: "",
    responseNote: "",
    officialReference: "",
    officialEvidenceNote: "",
    officialAttestation: false,
    packetGeneratedAt: null,
  };
}

export function loadDemoBundle(raw: string | null): DemoBundle {
  if (!raw) return createInitialBundle();
  try {
    const parsed = JSON.parse(raw) as DemoBundle;
    if (parsed.version !== 1 || !parsed.scenarios?.["ca-high-school"]) return createInitialBundle();
    return parsed;
  } catch {
    return createInitialBundle();
  }
}

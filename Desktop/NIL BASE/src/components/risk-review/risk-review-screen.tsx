"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  NbCard,
  NbSidePanel,
  NbStatusChip,
  NbWorkflowScreen,
} from "@/components/design-system";

type RiskCategory =
  | "COMPENSATION"
  | "BUSINESS_PURPOSE"
  | "ASSOCIATED_ENTITY"
  | "MISSING_DOCUMENTS"
  | "TIMING";
type RiskSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
type RiskState = "OPEN" | "NEEDS_REVIEW" | "RESOLVED";

interface RiskFlag {
  id: string;
  category: RiskCategory;
  title: string;
  severity: RiskSeverity;
  state: RiskState;
  trigger: string;
  whyItMatters: string;
  evidenceMissing: string;
  businessPurposeLogic: string;
  recommendedNextStep: string;
  owner: string;
  dueDate: string;
}

interface RevisionRequest {
  id: string;
  flagId: string;
  flagTitle: string;
  requestedOwner: string;
  requestedDueDate: string;
  note: string;
  createdAtIso: string;
}

const seededFlags: RiskFlag[] = [
  {
    id: "RISK-3021",
    category: "COMPENSATION",
    title: "Compensation structure includes equity kicker with undefined valuation method.",
    severity: "CRITICAL",
    state: "OPEN",
    trigger:
      "Draft agreement clause 4.2 references performance equity but no cap table or valuation memo is attached.",
    whyItMatters:
      "Undefined valuation mechanics create dispute exposure and can invalidate approval rationale for advisor-side review.",
    evidenceMissing:
      "Valuation memo, cap table snapshot, and compensation comparator from prior approved NIL deals.",
    businessPurposeLogic:
      "Need clear explanation that equity aligns to services delivered and is not a disguised recruiting inducement.",
    recommendedNextStep:
      "Request valuation backup and rewritten compensation appendix, then re-score economic risk.",
    owner: "R. Salinas (Lead Reviewer)",
    dueDate: "2026-03-30",
  },
  {
    id: "RISK-3018",
    category: "BUSINESS_PURPOSE",
    title: "Business purpose narrative is generic and not tied to measurable deliverables.",
    severity: "HIGH",
    state: "NEEDS_REVIEW",
    trigger:
      "Intake notes describe 'brand exposure' only; no campaign objective or KPI language appears in packet draft.",
    whyItMatters:
      "Weak purpose statements are a common reason review teams reject or delay submissions during clearance.",
    evidenceMissing:
      "Campaign brief, deliverable schedule, and objective metrics from counterparty statement of work.",
    businessPurposeLogic:
      "Need service-to-compensation mapping that explains value exchange and why timing is commercially necessary.",
    recommendedNextStep:
      "Issue revision request for objective-based purpose narrative and attach SOW evidence.",
    owner: "K. Patel (Ops Counsel)",
    dueDate: "2026-03-29",
  },
  {
    id: "RISK-3015",
    category: "ASSOCIATED_ENTITY",
    title: "Associated entity relationship chain is incomplete.",
    severity: "HIGH",
    state: "OPEN",
    trigger:
      "Counterparty listed as 'Prime Sports Ventures' but payment rider references affiliate 'PSV Holdings'.",
    whyItMatters:
      "Unclear beneficial-control relationships can hide conflict risk and complicate sign-off accountability.",
    evidenceMissing:
      "Corporate relationship chart, ownership declaration, and affiliate payment authorization.",
    businessPurposeLogic:
      "Need logic for why affiliate routing is operationally required versus direct payment from contracting party.",
    recommendedNextStep:
      "Collect entity-control documentation and update deal party table before escalation.",
    owner: "N. Brooks (Deal Ops)",
    dueDate: "2026-03-30",
  },
  {
    id: "RISK-3010",
    category: "MISSING_DOCUMENTS",
    title: "Missing signed draft and missing compliance memo attachment.",
    severity: "MEDIUM",
    state: "OPEN",
    trigger:
      "Packet checklist shows term sheet uploaded, but signed draft contract and compliance memo are absent.",
    whyItMatters:
      "Without core source documents, reviewer conclusions are not defensible as an evidence-first record.",
    evidenceMissing:
      "Signed draft contract PDF, compliance memorandum, and communication trail confirming counterparty edits.",
    businessPurposeLogic:
      "Need supporting memo that explains commercial context and confirms services are documented in source agreement.",
    recommendedNextStep:
      "Hold readiness status, request missing files, and re-run completeness check after upload.",
    owner: "D. Avery (Packet Ops)",
    dueDate: "2026-03-28",
  },
  {
    id: "RISK-3006",
    category: "TIMING",
    title: "Execution timeline conflicts with transfer-window advisory constraints.",
    severity: "HIGH",
    state: "NEEDS_REVIEW",
    trigger:
      "Execution requested during a transfer sensitivity window with no timing rationale included.",
    whyItMatters:
      "Timing mismatch increases scrutiny and creates avoidable process risk if context is undocumented.",
    evidenceMissing:
      "Window-timing rationale note and advisor attestation on transfer/recruiting context.",
    businessPurposeLogic:
      "Need explicit explanation for urgency and confirmation that deal timing follows legitimate commercial schedule.",
    recommendedNextStep:
      "Add timing rationale memo and update review note before moving to ready state.",
    owner: "M. Wynn (Advisor Ops)",
    dueDate: "2026-03-29",
  },
];

const categoryOrder: RiskCategory[] = [
  "COMPENSATION",
  "BUSINESS_PURPOSE",
  "ASSOCIATED_ENTITY",
  "MISSING_DOCUMENTS",
  "TIMING",
];

const categoryLabel: Record<RiskCategory, string> = {
  COMPENSATION: "Compensation Risk",
  BUSINESS_PURPOSE: "Business Purpose Risk",
  ASSOCIATED_ENTITY: "Associated-Entity Concerns",
  MISSING_DOCUMENTS: "Missing Documents",
  TIMING: "Timing Issues",
};

function severityTone(severity: RiskSeverity): "success" | "info" | "warning" | "danger" {
  if (severity === "CRITICAL") return "danger";
  if (severity === "HIGH") return "warning";
  if (severity === "MEDIUM") return "info";
  return "success";
}

function stateTone(state: RiskState): "success" | "info" | "warning" | "danger" {
  if (state === "RESOLVED") return "success";
  if (state === "NEEDS_REVIEW") return "warning";
  return "danger";
}

function toDateLabel(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function chipLabel(value: string): string {
  return value.replace(/_/g, " ").toLowerCase();
}

function severityRank(severity: RiskSeverity): number {
  if (severity === "CRITICAL") return 4;
  if (severity === "HIGH") return 3;
  if (severity === "MEDIUM") return 2;
  return 1;
}

function stateRank(state: RiskState): number {
  if (state === "OPEN") return 3;
  if (state === "NEEDS_REVIEW") return 2;
  return 1;
}

function isReleaseBlocking(flag: RiskFlag): boolean {
  if (flag.state === "RESOLVED") return false;
  return flag.severity === "CRITICAL" || flag.severity === "HIGH" || flag.state === "OPEN";
}

export function RiskReviewScreen({
  orgName,
  selectedCaseId = "DEAL-1045",
  narrativeMode = false,
}: {
  orgName: string;
  selectedCaseId?: string;
  narrativeMode?: boolean;
}) {
  const [flags] = useState<RiskFlag[]>(seededFlags);
  const [activeRevisionFlagId, setActiveRevisionFlagId] = useState<string | null>(null);
  const [revisionOwner, setRevisionOwner] = useState("");
  const [revisionDueDate, setRevisionDueDate] = useState("");
  const [revisionNote, setRevisionNote] = useState("");
  const [revisionRequests, setRevisionRequests] = useState<RevisionRequest[]>([]);

  const summary = useMemo(() => {
    const open = flags.filter((flag) => flag.state === "OPEN").length;
    const needsReview = flags.filter((flag) => flag.state === "NEEDS_REVIEW").length;
    const resolved = flags.filter((flag) => flag.state === "RESOLVED").length;
    const critical = flags.filter((flag) => flag.severity === "CRITICAL").length;
    const high = flags.filter((flag) => flag.severity === "HIGH").length;

    const readiness = Math.max(
      0,
      100 - critical * 22 - high * 11 - open * 6 - needsReview * 4,
    );

    return {
      open,
      needsReview,
      resolved,
      critical,
      high,
      readiness,
    };
  }, [flags]);

  const groupedFlags = useMemo(() => {
    return categoryOrder.map((category) => ({
      category,
      items: flags.filter((flag) => flag.category === category),
    }));
  }, [flags]);

  const aiTopFlags = useMemo(() => {
    return [...flags]
      .sort((a, b) => severityRank(b.severity) - severityRank(a.severity))
      .slice(0, 3);
  }, [flags]);

  const prioritizedFlags = useMemo(() => {
    return [...flags].sort((a, b) => {
      const severityDelta = severityRank(b.severity) - severityRank(a.severity);
      if (severityDelta !== 0) return severityDelta;
      const stateDelta = stateRank(b.state) - stateRank(a.state);
      if (stateDelta !== 0) return stateDelta;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });
  }, [flags]);

  const topBlockers = useMemo(
    () => prioritizedFlags.filter((flag) => isReleaseBlocking(flag)).slice(0, 3),
    [prioritizedFlags],
  );
  const primaryBlocker = topBlockers[0];
  const nextDueFlag = [...flags].sort(
    (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime(),
  )[0];

  function submitRevisionRequest(flag: RiskFlag) {
    if (!revisionOwner.trim() || !revisionDueDate || !revisionNote.trim()) return;

    const request: RevisionRequest = {
      id: `REV-${Math.floor(1000 + Math.random() * 9000)}`,
      flagId: flag.id,
      flagTitle: flag.title,
      requestedOwner: revisionOwner.trim(),
      requestedDueDate: revisionDueDate,
      note: revisionNote.trim(),
      createdAtIso: new Date().toISOString(),
    };

    setRevisionRequests((prev) => [request, ...prev].slice(0, 6));
    setActiveRevisionFlagId(null);
    setRevisionOwner("");
    setRevisionDueDate("");
    setRevisionNote("");
  }

  return (
    <NbWorkflowScreen
      rightRail={
        <NbSidePanel
          title="AI review sidecar"
          subtitle="Optional drafting support. Reviewer judgment remains primary."
        >
          <p className="nb-mono mb-3">ORG/{orgName.toUpperCase().slice(0, 8)} / MODE/RISK-MEMO</p>
          <div className="space-y-3">
            <div className="rounded-md border border-slate-800 bg-slate-900/50 p-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">
                Drafted rationale
              </p>
              <p className="mt-1 text-sm text-slate-200">
                The deal remains non-defensible for submission due to unresolved compensation
                mechanics, missing primary evidence, and incomplete associated-entity logic.
                Timing context also requires support before readiness can be justified.
              </p>
            </div>
            <div className="rounded-md border border-slate-800 bg-slate-900/50 p-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">
                Suggested next steps
              </p>
              <ul className="mt-2 space-y-1 text-sm text-slate-200">
                {aiTopFlags.map((flag, idx) => (
                  <li key={flag.id}>
                    {idx + 1}. Resolve {flag.id}: gather {flag.evidenceMissing.toLowerCase()}.
                  </li>
                ))}
                <li>4. Confirm business-purpose memo supports compensation and timing rationale.</li>
                <li>5. Re-run readiness scoring after revisions and evidence upload.</li>
              </ul>
            </div>
          </div>
        </NbSidePanel>
      }
    >
      <NbCard className="p-6" kicker="Risk Memo" title="Submission blocked until these issues clear">
        <div className="flex flex-wrap items-center gap-2">
          <NbStatusChip label="submission blocked" tone="danger" />
          <NbStatusChip label={`case ${selectedCaseId}`} tone="neutral" mono />
          <NbStatusChip label={`${summary.critical} critical`} tone="danger" />
          <NbStatusChip label={`${summary.high} high`} tone="warning" />
          <NbStatusChip label={`${summary.open} open owners`} tone="warning" />
        </div>
        <p className="mt-3 max-w-4xl text-sm text-slate-300">
          Primary blocker: {primaryBlocker?.id ?? "RISK"} owned by{" "}
          {primaryBlocker?.owner ?? "assigned reviewer"} due{" "}
          {toDateLabel(primaryBlocker?.dueDate ?? "2026-03-29")}. Submission stays blocked until
          evidence and logic gaps below are cleared.
        </p>
        <div className="mt-4 rounded-lg border border-red-600/80 bg-red-950/35 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-red-100">
              Case verdict: blocked for submission
            </p>
            <p className="nb-mono text-red-200">
              NEXT DUE / {toDateLabel(nextDueFlag?.dueDate ?? "2026-03-29")} / OWNER /{" "}
              {nextDueFlag?.owner ?? "TBD"}
            </p>
          </div>
          <p className="mt-1 text-sm text-red-100/90">
            Why blocked now: compensation valuation basis, affiliate control chain, and required
            evidence remain unresolved.
          </p>
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          {topBlockers.map((flag, index) => (
            <div
              key={flag.id}
              className={`rounded-md p-3 ${
                index === 0
                  ? "border border-red-500/80 bg-red-950/35 shadow-[0_0_0_1px_rgba(239,68,68,0.25)]"
                  : "border border-red-700/70 bg-red-950/20"
              }`}
            >
              <p className="nb-kicker text-red-300">
                {index === 0 ? "Primary blocker" : `Supporting blocker ${index + 1}`}
              </p>
              <p className="mt-1 text-sm text-red-100">{flag.title}</p>
              <p className="nb-mono mt-2 text-red-200">
                {flag.id} / OWNER {flag.owner.toUpperCase()} / DUE {toDateLabel(flag.dueDate).toUpperCase()}
              </p>
            </div>
          ))}
        </div>
        {narrativeMode ? (
          <div className="mt-4 rounded-md border border-red-800/60 bg-red-950/20 p-3">
            <p className="nb-kicker text-red-300">Narrative Focus: Why flagged</p>
            <p className="mt-1 text-sm text-red-100">
              {selectedCaseId} is blocked by unresolved compensation mechanics and incomplete
              associated-entity documentation. Clear these dependencies before readiness scoring.
            </p>
            <Link
              href={`/dashboard/evidence-packet?narrative=1&case=${selectedCaseId}`}
              className="mt-2 inline-flex text-sm font-medium text-red-200 hover:text-red-100"
            >
              Continue to evidence packet -&gt;
            </Link>
          </div>
        ) : null}
      </NbCard>

      <section className="grid gap-3 md:grid-cols-5">
        <NbCard className="p-4">
          <p className="nb-kicker">Open Risks</p>
          <p className="mt-2 text-2xl font-semibold text-red-300">{summary.open}</p>
        </NbCard>
        <NbCard className="p-4">
          <p className="nb-kicker">Needs Review</p>
          <p className="mt-2 text-2xl font-semibold text-amber-300">{summary.needsReview}</p>
        </NbCard>
        <NbCard className="p-4">
          <p className="nb-kicker">Critical Flags</p>
          <p className="mt-2 text-2xl font-semibold text-red-200">{summary.critical}</p>
        </NbCard>
        <NbCard className="p-4">
          <p className="nb-kicker">High Severity</p>
          <p className="mt-2 text-2xl font-semibold text-amber-200">{summary.high}</p>
        </NbCard>
        <NbCard className="p-4">
          <p className="nb-kicker">Submission Score</p>
          <p className="mt-2 text-2xl font-semibold text-slate-100">{summary.readiness}%</p>
        </NbCard>
      </section>

      <NbCard title="Issued revision orders" kicker="Ownership trail" className="p-6">
        {revisionRequests.length === 0 ? (
          <p className="text-sm text-slate-400">
            No revision orders issued in this session yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {revisionRequests.map((request) => (
              <li key={request.id} className="rounded-md border border-slate-800 bg-slate-900/50 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <NbStatusChip label="revision order" tone="warning" />
                  <span className="nb-mono">{request.id}</span>
                  <span className="text-sm text-slate-300">for {request.flagId}</span>
                </div>
                <p className="mt-1 text-sm text-slate-200">{request.flagTitle}</p>
                <p className="nb-mono mt-1">
                  OWNER/{request.requestedOwner} / DUE/{toDateLabel(request.requestedDueDate)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </NbCard>

      {groupedFlags.map((group) => (
        <NbCard
          key={group.category}
          title={categoryLabel[group.category]}
          kicker={
            group.items.some((item) => isReleaseBlocking(item))
              ? "Blocking memo detail"
              : "Supporting review detail"
          }
          className="p-6"
        >
          <div className="space-y-4">
            {group.items.map((flag) => (
              <article
                key={flag.id}
                className={`rounded-lg p-4 ${
                  isReleaseBlocking(flag)
                    ? "border border-red-800/45 bg-red-950/15"
                    : "border border-slate-800 bg-slate-900/40"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="nb-mono">{flag.id}</span>
                  <NbStatusChip label={chipLabel(flag.severity)} tone={severityTone(flag.severity)} />
                  <NbStatusChip
                    label={chipLabel(flag.state)}
                    tone={stateTone(flag.state)}
                  />
                  <NbStatusChip
                    label={isReleaseBlocking(flag) ? "release blocked" : "supporting concern"}
                    tone={isReleaseBlocking(flag) ? "danger" : "info"}
                  />
                </div>

                <h3 className="mt-2 text-base font-semibold text-slate-100">{flag.title}</h3>

                <dl className="mt-3 grid gap-3 md:grid-cols-2">
                  <MemoField label="Why it matters" value={flag.whyItMatters} />
                  <MemoField label="Missing evidence" value={flag.evidenceMissing} tone="danger" />
                  <MemoField
                    label={
                      flag.category === "BUSINESS_PURPOSE"
                        ? "Business-purpose logic gap"
                        : flag.category === "ASSOCIATED_ENTITY"
                          ? "Entity-control logic required"
                          : flag.category === "TIMING"
                            ? "Timing rationale required"
                            : "Supporting logic required"
                    }
                    value={flag.businessPurposeLogic}
                  />
                  <MemoField label="Next clearance step" value={flag.recommendedNextStep} tone="warning" />
                  <MemoField label="What triggered review" value={flag.trigger} />
                  <MemoField
                    label="Owner and due"
                    value={`${flag.owner} / ${toDateLabel(flag.dueDate)}`}
                    mono
                    tone="warning"
                  />
                </dl>

                <div className="mt-3 border-t border-slate-800 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRevisionFlagId((prev) => (prev === flag.id ? null : flag.id));
                      setRevisionOwner(flag.owner);
                      setRevisionDueDate(flag.dueDate);
                      setRevisionNote("");
                    }}
                    className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
                  >
                    {activeRevisionFlagId === flag.id
                      ? "Close revision order"
                      : "Issue revision order"}
                  </button>

                  {activeRevisionFlagId === flag.id ? (
                    <div className="mt-3 space-y-2 rounded-md border border-slate-800 bg-slate-950/50 p-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Revision order workflow
                      </p>
                      <div className="grid gap-2 md:grid-cols-2">
                        <label className="text-xs text-slate-400">
                          Owner
                          <input
                            value={revisionOwner}
                            onChange={(event) => setRevisionOwner(event.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                          />
                        </label>
                        <label className="text-xs text-slate-400">
                          Due date
                          <input
                            type="date"
                            value={revisionDueDate}
                            onChange={(event) => setRevisionDueDate(event.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                          />
                        </label>
                      </div>
                      <label className="text-xs text-slate-400">
                        Requested revision detail
                        <textarea
                          value={revisionNote}
                          onChange={(event) => setRevisionNote(event.target.value)}
                          rows={3}
                          className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                          placeholder="Specify exactly what evidence or logic is required to clear this flag."
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => submitRevisionRequest(flag)}
                        disabled={
                          !revisionOwner.trim() || !revisionDueDate || !revisionNote.trim()
                        }
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.08em] ${
                          !revisionOwner.trim() || !revisionDueDate || !revisionNote.trim()
                            ? "cursor-not-allowed bg-slate-700 text-slate-500"
                            : "bg-amber-400 text-slate-950 hover:bg-amber-300"
                        }`}
                      >
                        Record revision order
                      </button>
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </NbCard>
      ))}
    </NbWorkflowScreen>
  );
}

function MemoField({
  label,
  value,
  mono = false,
  tone = "default",
}: {
  label: string;
  value: string;
  mono?: boolean;
  tone?: "default" | "warning" | "danger";
}) {
  const toneClass =
    tone === "danger"
      ? "border-red-900/60 bg-red-950/25"
      : tone === "warning"
        ? "border-amber-900/60 bg-amber-950/25"
        : "border-slate-800 bg-slate-950/45";
  return (
    <div className={`rounded-md border p-3 ${toneClass}`}>
      <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-400">{label}</dt>
      <dd className={mono ? "nb-mono mt-1 text-slate-300" : "mt-1 text-sm text-slate-200"}>
        {value}
      </dd>
    </div>
  );
}

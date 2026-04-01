"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { NbCard, NbSidePanel, NbStatusChip, NbWorkflowScreen } from "@/components/design-system";
import { formatDemoTimestamp } from "@/lib/demo/demo-data";

type EventStatus = "requested" | "revision" | "approved" | "submitted" | "closed";

interface AuditEvent {
  id: string;
  caseId: string;
  packetVersion: string;
  timestamp: string;
  actor: string;
  status: EventStatus;
  detail: string;
}

interface VersionDiff {
  id: string;
  caseId: string;
  fromVersion: string;
  toVersion: string;
  requestedBy: string;
  changedAt: string;
  changes: string[];
}

const timeline: AuditEvent[] = [
  {
    id: "EVT-9001",
    caseId: "DEAL-1045",
    packetVersion: "v1",
    timestamp: "2026-03-24 09:12",
    actor: "D. Avery (Packet Ops)",
    status: "requested",
    detail: "Initial packet submitted for internal reviewer assignment.",
  },
  {
    id: "EVT-9004",
    caseId: "DEAL-1045",
    packetVersion: "v1",
    timestamp: "2026-03-25 11:38",
    actor: "K. Patel (Counsel)",
    status: "revision",
    detail: "Revision requested for business-purpose narrative and valuation support.",
  },
  {
    id: "EVT-9008",
    caseId: "DEAL-1045",
    packetVersion: "v2",
    timestamp: "2026-03-26 14:21",
    actor: "R. Salinas (Advisor)",
    status: "submitted",
    detail: "Updated packet re-submitted with compensation benchmark appendix.",
  },
  {
    id: "EVT-9012",
    caseId: "DEAL-1045",
    packetVersion: "v2",
    timestamp: "2026-03-27 10:03",
    actor: "N. Brooks (Deal Ops)",
    status: "revision",
    detail: "Revision requested for associated-entity ownership support document.",
  },
  {
    id: "EVT-9019",
    caseId: "DEAL-1045",
    packetVersion: "v3",
    timestamp: "2026-03-28 12:14",
    actor: "K. Patel (Counsel)",
    status: "approved",
    detail: "Legal review approved with documented readiness conditions satisfied.",
  },
  {
    id: "EVT-9021",
    caseId: "DEAL-1045",
    packetVersion: "v3",
    timestamp: "2026-03-28 12:20",
    actor: "R. Salinas (Advisor)",
    status: "closed",
    detail: "Final approval stamp recorded and case marked ready for release.",
  },
];

const versionDiffs: VersionDiff[] = [
  {
    id: "DIFF-551",
    caseId: "DEAL-1045",
    fromVersion: "v1",
    toVersion: "v2",
    requestedBy: "K. Patel",
    changedAt: "2026-03-26 14:21",
    changes: [
      "Added business-purpose memo with objective-based service mapping.",
      "Attached compensation benchmark sheet and pricing rationale.",
      "Updated executive summary to reflect documented evidence sources.",
    ],
  },
  {
    id: "DIFF-557",
    caseId: "DEAL-1045",
    fromVersion: "v2",
    toVersion: "v3",
    requestedBy: "N. Brooks",
    changedAt: "2026-03-28 11:56",
    changes: [
      "Added associated-entity ownership declaration and affiliate payment logic.",
      "Included signed attestation for transfer-window timing context.",
      "Updated approval checklist to reflect required-item completion.",
    ],
  },
];

function statusTone(status: EventStatus): "neutral" | "info" | "success" | "warning" | "danger" {
  if (status === "approved" || status === "closed") return "success";
  if (status === "submitted") return "info";
  if (status === "revision") return "warning";
  return "neutral";
}

function statusLabel(status: EventStatus): string {
  if (status === "requested") return "approval requested";
  if (status === "revision") return "revision requested";
  if (status === "submitted") return "re-submitted";
  if (status === "approved") return "approved";
  return "finalized";
}

function chipLabel(value: string): string {
  return value.replace(/_/g, " ").replace(/-/g, " ").toLowerCase();
}

function actorRole(actor: string): string {
  const match = actor.match(/\(([^)]+)\)/);
  return match?.[1] ?? "Unassigned";
}

function eventClass(status: EventStatus): "request" | "revision" | "resubmission" | "approval" | "finalization" {
  if (status === "requested") return "request";
  if (status === "revision") return "revision";
  if (status === "submitted") return "resubmission";
  if (status === "approved") return "approval";
  return "finalization";
}

function eventClassTone(
  value: ReturnType<typeof eventClass>,
): "neutral" | "info" | "success" | "warning" | "danger" {
  if (value === "revision") return "warning";
  if (value === "resubmission") return "info";
  if (value === "approval" || value === "finalization") return "success";
  return "neutral";
}

function eventClassLabel(value: ReturnType<typeof eventClass>): string {
  if (value === "request") return "request";
  if (value === "revision") return "revision";
  if (value === "resubmission") return "re-submission";
  if (value === "approval") return "approval";
  return "finalization";
}

export function ApprovalsAuditTrailScreen({
  orgName,
  selectedCaseId = "DEAL-1045",
  narrativeMode = false,
}: {
  orgName: string;
  selectedCaseId?: string;
  narrativeMode?: boolean;
}) {
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const currentStatus = timeline[timeline.length - 1];
  const revisionEvents = timeline.filter((event) => event.status === "revision");
  const lastVersion = currentStatus?.packetVersion ?? "v?";
  const timelineStart = timeline[0];
  const timelineEnd = timeline[timeline.length - 1];
  const authorityRoles = Array.from(new Set(timeline.map((event) => actorRole(event.actor))));

  const auditSummaryText = useMemo(() => {
    const lines: string[] = [];
    lines.push(`NIL Base Audit Summary / ${orgName}`);
    lines.push("====================================");
    lines.push(`Current status: ${currentStatus ? statusLabel(currentStatus.status) : "unknown"}`);
    lines.push("");
    lines.push("Approval Timeline");
    for (const event of timeline) {
      lines.push(
        `- [${event.timestamp}] ${event.caseId} ${event.packetVersion} / ${event.actor} / ${statusLabel(
          event.status,
        )} / ${event.detail}`,
      );
    }
    lines.push("");
    lines.push("Version Diffs");
    for (const diff of versionDiffs) {
      lines.push(
        `- ${diff.caseId} ${diff.fromVersion} -> ${diff.toVersion} (requested by ${diff.requestedBy}, ${diff.changedAt})`,
      );
      for (const change of diff.changes) {
        lines.push(`  * ${change}`);
      }
    }
    return lines.join("\n");
  }, [currentStatus, orgName]);

  function exportSummary() {
    const blob = new Blob([auditSummaryText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nil-base-audit-summary-DEAL-1045.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setExportNotice("Signed record summary exported for legal and operator authority handoff.");
  }

  return (
    <NbWorkflowScreen
      rightRail={
        <NbSidePanel
          title="Current release status"
          subtitle="Single source of truth for legal readiness."
        >
          {currentStatus ? (
            <div className="space-y-3">
              <NbStatusChip
                label={statusLabel(currentStatus.status)}
                tone={statusTone(currentStatus.status)}
              />
              <p className="text-sm text-slate-200">{currentStatus.detail}</p>
              <p className="nb-mono">
                CASE/{currentStatus.caseId} / VERSION/{currentStatus.packetVersion}
              </p>
              <p className="nb-mono">AT/{formatDemoTimestamp(currentStatus.timestamp)}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-400">No status marker available.</p>
          )}
        </NbSidePanel>
      }
    >
      <NbCard className="p-6" kicker="Approvals Ledger" title="Immutable decision record">
        <p className="max-w-3xl text-sm text-slate-300">
          Timestamped, actor-attributed, and version-bound release proof for this case.
        </p>
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          <div className="rounded-md border border-slate-800 bg-slate-900/40 p-3">
            <p className="nb-kicker">Record anchor</p>
            <p className="nb-mono mt-1">CASE/{selectedCaseId} / VER/{lastVersion}</p>
          </div>
          <div className="rounded-md border border-slate-800 bg-slate-900/40 p-3">
            <p className="nb-kicker">Authority chain</p>
            <p className="nb-mono mt-1">{authorityRoles.length} ROLES / {timeline.length} ATTESTED EVENTS</p>
          </div>
          <div className="rounded-md border border-emerald-800/60 bg-emerald-950/20 p-3">
            <p className="nb-kicker">Release verdict</p>
            <p className="text-sm font-semibold text-emerald-200">
              {currentStatus ? statusLabel(currentStatus.status) : "unknown"}
            </p>
          </div>
        </div>
        <div className="mt-2 rounded-md border border-slate-800 bg-slate-950/45 px-3 py-2">
          <p className="nb-mono">
            RECORD SEAL / START {timelineStart?.id ?? "EVT"} @{timelineStart ? formatDemoTimestamp(timelineStart.timestamp) : "--"}
            {" · "}END {timelineEnd?.id ?? "EVT"} @{timelineEnd ? formatDemoTimestamp(timelineEnd.timestamp) : "--"}
          </p>
        </div>
        {narrativeMode ? (
          <div className="mt-4 rounded-md border border-emerald-800/60 bg-emerald-950/20 p-3">
            <p className="nb-kicker text-emerald-300">Narrative Focus: Defensible release</p>
            <p className="mt-1 text-sm text-emerald-100">
              {selectedCaseId} is only promotion-ready after revision lineage, actor decisions, and
              version deltas are fully auditable.
            </p>
            <Link
              href={`/dashboard/athlete-record?narrative=1&case=${selectedCaseId}`}
              className="mt-2 inline-flex text-sm font-medium text-emerald-200 hover:text-emerald-100"
            >
              Continue to portable athlete record -&gt;
            </Link>
          </div>
        ) : null}
      </NbCard>

      <section className="grid gap-4 md:grid-cols-4">
        <NbCard className="p-4">
          <p className="nb-kicker">Attested events</p>
          <p className="mt-2 text-2xl font-semibold text-slate-100">{timeline.length}</p>
        </NbCard>
        <NbCard className="p-4">
          <p className="nb-kicker">Challenge events</p>
          <p className="mt-2 text-2xl font-semibold text-amber-300">{revisionEvents.length}</p>
        </NbCard>
        <NbCard className="p-4">
          <p className="nb-kicker">Version lineage</p>
          <p className="mt-2 text-2xl font-semibold text-sky-300">
            {versionDiffs[0]?.fromVersion ?? "v?"} → {lastVersion}
          </p>
        </NbCard>
        <NbCard className="p-4">
          <p className="nb-kicker">Final authorizer</p>
          <p className="mt-2 text-sm font-semibold text-emerald-300">
            {timelineEnd?.actor ?? "unknown"}
          </p>
        </NbCard>
      </section>

      <NbCard
        className="p-6"
        kicker="Chronology"
        title="Decision timeline"
        actions={
          <button
            type="button"
            onClick={exportSummary}
            className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
          >
            Export signed record summary
          </button>
        }
      >
        <ol className="space-y-3">
          {timeline.map((event) => (
            <li key={event.id} className="rounded-md border border-slate-800 bg-slate-900/45 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <NbStatusChip label={chipLabel(statusLabel(event.status))} tone={statusTone(event.status)} />
                <NbStatusChip
                  label={eventClassLabel(eventClass(event.status))}
                  tone={eventClassTone(eventClass(event.status))}
                />
                <NbStatusChip label={chipLabel(actorRole(event.actor))} tone="neutral" />
                <span className="nb-mono">{event.id}</span>
                <span className="nb-mono">CASE/{event.caseId}</span>
                <span className="nb-mono">VER/{event.packetVersion}</span>
                <span className="nb-mono">
                  PROOF/{event.id.replace("EVT-", "A")}-{event.packetVersion}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-100">{event.detail}</p>
              <p className="nb-mono mt-1">
                AT/{formatDemoTimestamp(event.timestamp)} / ACTOR/{event.actor}
              </p>
            </li>
          ))}
        </ol>
        {exportNotice ? (
          <p className="mt-3 rounded-md border border-sky-900/60 bg-sky-950/20 px-3 py-2 text-sm text-sky-200">
            {exportNotice}
          </p>
        ) : null}
      </NbCard>

      <section className="grid gap-4 xl:grid-cols-2">
        <NbCard className="p-6" kicker="Version-bound delta proof" title="What changed">
          <ul className="space-y-3">
            {versionDiffs.map((diff) => (
              <li key={diff.id} className="rounded-md border border-slate-800 bg-slate-900/45 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <NbStatusChip label={`${diff.fromVersion} -> ${diff.toVersion}`} tone="info" mono />
                  <span className="nb-mono">{diff.id}</span>
                  <span className="nb-mono">CASE/{diff.caseId}</span>
                  <span className="nb-mono">DELTA/{diff.fromVersion}-{diff.toVersion}-{diff.id}</span>
                </div>
                <p className="mt-1 text-sm text-slate-300">
                  Transition {diff.fromVersion} -&gt; {diff.toVersion} requested by{" "}
                  <span className="text-slate-100">{diff.requestedBy}</span> at{" "}
                  <span className="nb-mono">{formatDemoTimestamp(diff.changedAt)}</span>
                </p>
                <ul className="mt-2 space-y-1">
                  {diff.changes.map((change) => (
                    <li key={change} className="text-sm text-slate-200">
                      + {change}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </NbCard>

        <NbCard className="p-6" kicker="Challenge chain only" title="Revision requests">
          <ul className="space-y-2">
            {revisionEvents.map((event) => (
              <li key={event.id} className="rounded-md border border-amber-800/50 bg-amber-950/15 p-3">
                <div className="flex items-center gap-2">
                  <NbStatusChip label="revision requested" tone="warning" />
                  <NbStatusChip label={chipLabel(actorRole(event.actor))} tone="neutral" />
                  <span className="nb-mono">{event.id}</span>
                  <span className="nb-mono">VER/{event.packetVersion}</span>
                </div>
                <p className="mt-1 text-sm text-slate-100">{event.detail}</p>
                <p className="nb-mono mt-1">
                  REQUESTED BY/{event.actor} / AT/{formatDemoTimestamp(event.timestamp)} / CHALLENGE/{event.id}-{event.packetVersion}
                </p>
              </li>
            ))}
          </ul>
        </NbCard>
      </section>
    </NbWorkflowScreen>
  );
}

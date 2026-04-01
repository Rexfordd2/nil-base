"use client";

import { useMemo, useState } from "react";
import {
  NbCard,
  NbDataTable,
  NbFileRow,
  NbSidePanel,
  NbStatusChip,
  NbTimeline,
  NbWorkflowScreen,
} from "@/components/design-system";
import { formatDemoTimestamp } from "@/lib/demo/demo-data";

interface DealHistoryRow {
  id: string;
  counterparty: string;
  value: string;
  status: "in review" | "ready" | "submitted" | "closed";
  updatedAt: string;
}

interface PacketRow {
  id: string;
  version: string;
  status: "draft" | "submitted" | "approved";
  submittedAt: string;
}

interface ApprovalRow {
  id: string;
  action: string;
  actor: string;
  timestamp: string;
}

interface ContinuityAlert {
  id: string;
  message: string;
  severity: "warning" | "danger" | "info";
  context: string;
}

const dealHistoryRows: DealHistoryRow[] = [
  {
    id: "DEAL-1045",
    counterparty: "AthleteFuel Collective",
    value: "$75,000 + incentives",
    status: "in review",
    updatedAt: "2026-03-28 12:14",
  },
  {
    id: "DEAL-1022",
    counterparty: "Prime Sports Ventures",
    value: "$42,500",
    status: "submitted",
    updatedAt: "2026-02-12 09:40",
  },
  {
    id: "DEAL-0987",
    counterparty: "Coastline Brand Group",
    value: "$30,000",
    status: "closed",
    updatedAt: "2025-12-08 16:21",
  },
];

const packetRows: PacketRow[] = [
  { id: "PKT-5101", version: "v1", status: "submitted", submittedAt: "2026-03-24 09:12" },
  { id: "PKT-5101", version: "v2", status: "submitted", submittedAt: "2026-03-26 14:21" },
  { id: "PKT-5101", version: "v3", status: "approved", submittedAt: "2026-03-28 12:20" },
];

const approvalHistoryRows: ApprovalRow[] = [
  {
    id: "APR-4401",
    action: "Legal reviewer approved with conditions",
    actor: "K. Patel",
    timestamp: "2026-03-28 12:05",
  },
  {
    id: "APR-4402",
    action: "Advisor approval stamp recorded",
    actor: "R. Salinas",
    timestamp: "2026-03-28 12:20",
  },
  {
    id: "APR-4310",
    action: "Revision request issued for valuation appendix",
    actor: "N. Brooks",
    timestamp: "2026-03-27 10:03",
  },
];

const continuityAlerts: ContinuityAlert[] = [
  {
    id: "ALT-2101",
    message: "School context changed from Texas to Florida State; confirm carry-forward evidence references current institution.",
    severity: "warning",
    context: "School change / 3 days ago",
  },
  {
    id: "ALT-2102",
    message: "Primary advisor changed; re-issue record handoff package to updated representation chain.",
    severity: "danger",
    context: "Advisor change / yesterday",
  },
  {
    id: "ALT-2103",
    message: "Transfer-window timeline updated; revalidate deal timing notes in active packets.",
    severity: "info",
    context: "Transfer event / 1 day ago",
  },
];

const supportingDocs = [
  {
    id: "DOC-9101",
    filename: "signed-draft-agreement-v3.pdf",
    sizeLabel: "842 KB",
    versionLabel: "v3",
    state: "ready" as const,
  },
  {
    id: "DOC-9107",
    filename: "advisor-transition-memo.pdf",
    sizeLabel: "118 KB",
    versionLabel: "v1",
    state: "needs-review" as const,
  },
  {
    id: "DOC-9110",
    filename: "transfer-window-context-note.docx",
    sizeLabel: "64 KB",
    versionLabel: "v2",
    state: "ready" as const,
  },
];

const advisorNotesSeed = [
  "Portable record maintained as operator-held ledger. Institution changes do not reset record lineage.",
  "Current advisor handoff requires updated authorization letter before next submission.",
];

function severityTone(
  severity: ContinuityAlert["severity"],
): "warning" | "danger" | "info" | "success" | "neutral" {
  if (severity === "danger") return "danger";
  if (severity === "warning") return "warning";
  return "info";
}

function dealStatusTone(
  status: DealHistoryRow["status"],
): "warning" | "danger" | "info" | "success" | "neutral" {
  if (status === "in review") return "warning";
  if (status === "ready") return "success";
  if (status === "submitted") return "info";
  return "neutral";
}

function packetTone(
  status: PacketRow["status"],
): "warning" | "danger" | "info" | "success" | "neutral" {
  if (status === "approved") return "success";
  if (status === "submitted") return "info";
  return "neutral";
}

export function PortableAthleteRecordScreen({
  orgName,
  selectedCaseId = "DEAL-1034",
  narrativeMode = false,
}: {
  orgName: string;
  selectedCaseId?: string;
  narrativeMode?: boolean;
}) {
  const [advisorNotes, setAdvisorNotes] = useState<string[]>(advisorNotesSeed);
  const [draftNote, setDraftNote] = useState("");
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const activeController = "R. Salinas";
  const ledgerVersion = "v4";
  const continuityProof = {
    deals: dealHistoryRows.length,
    packetVersions: packetRows.length,
    approvals: approvalHistoryRows.length,
    evidenceDocs: supportingDocs.length,
  };

  const timelineItems = useMemo(
    () => [
      {
        id: "TL-1001",
        title: "Record established under independent operator ledger",
        detail: "Changed: record created. Intact: foundational ID and prior deal lineage persisted.",
        meta: "2025-08-10 09:04 / EVENT BASELINE",
        tone: "success" as const,
      },
      {
        id: "TL-1009",
        title: "Transfer event recorded",
        detail: "Changed: school context. Intact: approvals, packet versions, and deal history remained bound to AR-22017.",
        meta: "2026-03-25 11:12 / EVENT SCHOOL-CONTEXT",
        tone: "warning" as const,
      },
      {
        id: "TL-1014",
        title: "Advisor transition logged",
        detail: "Changed: control owner. Intact: decision chronology and record authority trail.",
        meta: "2026-03-27 15:33 / EVENT CONTROL-TRANSITION",
        tone: "danger" as const,
      },
      {
        id: "TL-1018",
        title: "Carry-forward package queued",
        detail: "Changed: destination context. Intact: all evidence, approvals, and active case references.",
        meta: "2026-03-28 10:45 / EVENT READY-TO-CARRY",
        tone: "info" as const,
      },
    ],
    [],
  );

  function carryForwardRecord() {
    setActionNotice(
      "Carry-forward ledger package sealed: continuity record, active deals, approvals, and evidence set prepared for controlled handoff.",
    );
  }

  function addAdvisorNote() {
    const note = draftNote.trim();
    if (!note) return;
    setAdvisorNotes((prev) => [note, ...prev].slice(0, 12));
    setDraftNote("");
    setActionNotice("Continuity note recorded to operator-held ledger.");
  }

  return (
    <NbWorkflowScreen
      rightRail={
        <NbSidePanel
          title="Continuity alerts"
          subtitle="Independent context changes requiring operator action."
        >
          <p className="nb-mono mb-3">RECORD/AR-22017 / ORG/{orgName.slice(0, 8).toUpperCase()}</p>
          <ul className="space-y-2">
            {continuityAlerts.map((alert) => (
              <li key={alert.id} className="rounded-md border border-slate-800 bg-slate-900/50 p-3">
                <div className="flex items-center gap-2">
                  <NbStatusChip label={alert.severity} tone={severityTone(alert.severity)} />
                  <span className="nb-mono">{alert.id}</span>
                </div>
                <p className="mt-1 text-sm text-slate-200">{alert.message}</p>
                <p className="nb-mono mt-1">{alert.context}</p>
              </li>
            ))}
          </ul>
        </NbSidePanel>
      }
    >
      <NbCard
        className="p-6"
        kicker="Portable Athlete Record"
        title="Operator-controlled continuity ledger"
        actions={
          <button
            type="button"
            onClick={carryForwardRecord}
            className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-slate-950 hover:bg-white"
          >
            Execute carry-forward ledger
          </button>
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <p className="nb-kicker">Record anchor</p>
            <p className="nb-mono mt-1 text-slate-300">AR-22017 · LEDGER {ledgerVersion}</p>
            <p className="mt-1 text-sm text-slate-200">Arianna Cole</p>
          </div>
          <div>
            <p className="nb-kicker">Control state</p>
            <p className="text-sm text-slate-300">Operator-held continuity control</p>
            <p className="nb-mono mt-1">ACTIVE CONTROLLER/{activeController}</p>
          </div>
          <div>
            <p className="nb-kicker">Current context</p>
            <p className="text-sm text-slate-300">Florida State · Advisor transition complete</p>
            <p className="nb-mono mt-1">CASE/{selectedCaseId} · CONTINUITY/WATCH</p>
          </div>
        </div>
        <div className="mt-4 rounded-md border border-sky-800/60 bg-sky-950/20 p-3">
          <p className="nb-kicker text-sky-300">Portability proof</p>
          <p className="mt-1 text-sm text-slate-200">
            Context can change; record lineage does not. School/advisor transitions update operating
            context while deal history, packet versions, approval chronology, and evidence IDs stay
            bound to AR-22017.
          </p>
          <p className="nb-mono mt-2 text-sky-200">
            INTACT: DEALS/{continuityProof.deals} · PACKETS/{continuityProof.packetVersions} · APPROVALS/
            {continuityProof.approvals} · EVIDENCE/{continuityProof.evidenceDocs}
          </p>
        </div>
        {narrativeMode ? (
          <div className="mt-4 rounded-md border border-sky-800/60 bg-sky-950/20 p-3">
            <p className="nb-kicker text-sky-300">Narrative Focus: Portable by design</p>
            <p className="mt-1 text-sm text-sky-100">
              {selectedCaseId} now carries forward as an operator-controlled ledger with approvals,
              packet lineage, and representation context preserved across transitions.
            </p>
          </div>
        ) : null}
        {actionNotice ? (
          <p className="mt-3 rounded-md border border-sky-900/60 bg-sky-950/20 px-3 py-2 text-sm text-sky-200">
            {actionNotice}
          </p>
        ) : null}
      </NbCard>

      <section className="grid gap-4 xl:grid-cols-2">
        <NbCard title="Transfer timeline" kicker="Continuity proof chronology" className="p-6">
          <NbTimeline items={timelineItems} />
        </NbCard>
        <NbCard title="Representation chain" kicker="Control authority" className="p-6">
          <div className="space-y-2">
            <div className="rounded-md border border-emerald-800/55 bg-emerald-950/15 p-3">
              <p className="text-sm font-medium text-slate-100">Primary advisor: {activeController}</p>
              <p className="nb-mono mt-1">ROLE/LEAD-CONTROLLER / ACTIVE SINCE 2026-03-27 / AUTHORITY CURRENT</p>
            </div>
            <div className="rounded-md border border-slate-800 bg-slate-900/40 p-3">
              <p className="text-sm font-medium text-slate-100">Counsel reviewer: K. Patel</p>
              <p className="nb-mono mt-1">ROLE/COUNSEL-REVIEWER / REVIEW AUTHORITY ACTIVE</p>
            </div>
            <div className="rounded-md border border-slate-800 bg-slate-900/40 p-3">
              <p className="text-sm font-medium text-slate-100">Previous advisor: M. Wynn</p>
              <p className="nb-mono mt-1">ROLE/PRIOR-CONTROLLER / TRANSITION CLOSED / AUTHORITY HISTORICAL</p>
            </div>
          </div>
        </NbCard>
      </section>

      <NbCard title="Deal ledger" kicker="Cross-context durable history" className="p-6">
        <p className="mb-3 text-sm text-slate-300">
          Deal lineage remains attached to the same record anchor through school and control transitions.
        </p>
        <NbDataTable
          rows={dealHistoryRows}
          getRowKey={(row) => row.id}
          columns={[
            { key: "case", label: "Case ID", mono: true, render: (row) => row.id },
            { key: "counterparty", label: "Counterparty", render: (row) => row.counterparty },
            { key: "value", label: "Value", render: (row) => row.value },
            {
              key: "status",
              label: "State",
              render: (row) => <NbStatusChip label={row.status} tone={dealStatusTone(row.status)} />,
            },
            {
              key: "updated",
              label: "Updated",
              mono: true,
              align: "right",
              render: (row) => formatDemoTimestamp(row.updatedAt),
            },
          ]}
        />
      </NbCard>

      <section className="grid gap-4 xl:grid-cols-2">
        <NbCard title="Submitted packets" kicker="Packet lineage" className="p-6">
          <ul className="space-y-2">
            {packetRows.map((row) => (
              <li key={`${row.id}-${row.version}`} className="rounded-md border border-slate-800 bg-slate-900/45 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <NbStatusChip label={row.status} tone={packetTone(row.status)} />
                  <span className="nb-mono">{row.id}</span>
                  <span className="nb-mono">{row.version}</span>
                </div>
                <p className="nb-mono mt-1">SUBMITTED {formatDemoTimestamp(row.submittedAt)}</p>
              </li>
            ))}
          </ul>
        </NbCard>

        <NbCard title="Approval history" kicker="Decision lineage" className="p-6">
          <ul className="space-y-2">
            {approvalHistoryRows.map((row) => (
              <li key={row.id} className="rounded-md border border-slate-800 bg-slate-900/45 p-3">
                <p className="text-sm text-slate-100">{row.action}</p>
                <p className="nb-mono mt-1">
                  {row.id} / {row.actor} / {formatDemoTimestamp(row.timestamp)}
                </p>
              </li>
            ))}
          </ul>
        </NbCard>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <NbCard title="Supporting documents" kicker="Portable evidence set" className="p-6">
          <div className="space-y-2">
            {supportingDocs.map((doc) => (
              <div key={doc.id} className="rounded-md border border-slate-800 bg-slate-900/35 p-2.5">
                <NbFileRow
                  filename={doc.filename}
                  sizeLabel={doc.sizeLabel}
                  versionLabel={doc.versionLabel}
                  state={doc.state}
                />
                <p className="nb-mono mt-1">
                  DOC/{doc.id} · VER/{doc.versionLabel.toUpperCase()} · STATE/{doc.state.toUpperCase()}
                </p>
              </div>
            ))}
          </div>
        </NbCard>

        <NbCard title="Continuity notes" kicker="Operator annotations" className="p-5">
          <div className="space-y-2">
            {advisorNotes.map((note) => (
              <div
                key={note}
                className="rounded-md border border-slate-800/70 bg-slate-950/35 p-2.5 text-sm text-slate-300"
              >
                {note}
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-2">
            <textarea
              value={draftNote}
              onChange={(event) => setDraftNote(event.target.value)}
              rows={3}
              placeholder="Add continuity-specific operator note..."
              className="w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600"
            />
            <button
              type="button"
              onClick={addAdvisorNote}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-slate-100"
            >
              Save note
            </button>
          </div>
        </NbCard>
      </section>
    </NbWorkflowScreen>
  );
}

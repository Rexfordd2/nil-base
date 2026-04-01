"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  NbCard,
  NbFileRow,
  NbSidePanel,
  NbStatusChip,
  NbWorkflowScreen,
} from "@/components/design-system";
import { formatDemoDate, formatDemoTimestamp } from "@/lib/demo/demo-data";

type ChecklistState = "complete" | "in-progress" | "missing";
type EvidenceTag =
  | "Core Agreement"
  | "Business Purpose Support"
  | "Compensation Evidence"
  | "Entity Verification"
  | "Timing and Window Context"
  | "Communications";

interface ChecklistItem {
  id: string;
  label: string;
  required: boolean;
  state: ChecklistState;
  owner: string;
  dueDate: string;
}

interface PacketDocument {
  id: string;
  filename: string;
  sizeLabel: string;
  versionLabel: string;
  state: "ready" | "processing" | "needs-review";
  tag: EvidenceTag;
  required: boolean;
}

interface PacketVersion {
  id: string;
  version: string;
  status: "draft" | "reviewed" | "submitted" | "approved";
  createdAt: string;
  author: string;
  note: string;
}

const seededChecklist: ChecklistItem[] = [
  {
    id: "CL-01",
    label: "Signed draft agreement attached",
    required: true,
    state: "complete",
    owner: "D. Avery",
    dueDate: "2026-03-28",
  },
  {
    id: "CL-02",
    label: "Business-purpose memo references measurable outputs",
    required: true,
    state: "in-progress",
    owner: "K. Patel",
    dueDate: "2026-03-29",
  },
  {
    id: "CL-03",
    label: "Associated-entity ownership declaration attached",
    required: true,
    state: "missing",
    owner: "N. Brooks",
    dueDate: "2026-03-30",
  },
  {
    id: "CL-04",
    label: "Compensation benchmark support included",
    required: true,
    state: "in-progress",
    owner: "R. Salinas",
    dueDate: "2026-03-29",
  },
  {
    id: "CL-05",
    label: "Transfer-window context memo",
    required: false,
    state: "complete",
    owner: "M. Wynn",
    dueDate: "2026-03-30",
  },
  {
    id: "CL-06",
    label: "Counterparty communication trail",
    required: false,
    state: "in-progress",
    owner: "D. Avery",
    dueDate: "2026-03-30",
  },
];

const seededDocuments: PacketDocument[] = [
  {
    id: "DOC-9201",
    filename: "signed-draft-agreement-v3.pdf",
    sizeLabel: "842 KB",
    versionLabel: "v3",
    state: "ready",
    tag: "Core Agreement",
    required: true,
  },
  {
    id: "DOC-9202",
    filename: "business-purpose-memo-v2.docx",
    sizeLabel: "186 KB",
    versionLabel: "v2",
    state: "needs-review",
    tag: "Business Purpose Support",
    required: true,
  },
  {
    id: "DOC-9203",
    filename: "comp-benchmark-sheet-q1.xlsx",
    sizeLabel: "96 KB",
    versionLabel: "v1",
    state: "ready",
    tag: "Compensation Evidence",
    required: true,
  },
  {
    id: "DOC-9204",
    filename: "counterparty-email-chain.msg",
    sizeLabel: "211 KB",
    versionLabel: "v1",
    state: "processing",
    tag: "Communications",
    required: false,
  },
];

const seededVersions: PacketVersion[] = [
  {
    id: "PV-111",
    version: "v1",
    status: "draft",
    createdAt: "2026-03-24 09:22",
    author: "D. Avery",
    note: "Initial packet assembly from intake + draft agreement.",
  },
  {
    id: "PV-112",
    version: "v2",
    status: "reviewed",
    createdAt: "2026-03-26 14:08",
    author: "K. Patel",
    note: "Added reviewer comments and compensation benchmark support.",
  },
  {
    id: "PV-113",
    version: "v3",
    status: "submitted",
    createdAt: "2026-03-28 11:40",
    author: "R. Salinas",
    note: "Submitted to clearance desk pending entity verification support.",
  },
];

const seededApprovals = [
  {
    id: "APR-4401",
    role: "Reviewer",
    signer: "K. Patel",
    status: "Approved with conditions",
    at: "2026-03-28 12:05",
  },
  {
    id: "APR-4402",
    role: "Advisor",
    signer: "R. Salinas",
    status: "Approved",
    at: "2026-03-28 12:11",
  },
];

function stateTone(state: ChecklistState): "success" | "info" | "warning" | "danger" {
  if (state === "complete") return "success";
  if (state === "in-progress") return "warning";
  return "danger";
}

function versionTone(
  status: PacketVersion["status"],
): "success" | "info" | "warning" | "danger" | "neutral" {
  if (status === "approved") return "success";
  if (status === "submitted") return "info";
  if (status === "reviewed") return "warning";
  return "neutral";
}

function chipLabel(value: string): string {
  return value.replace(/_/g, " ").replace(/-/g, " ").toLowerCase();
}

export function EvidencePacketBuilder({
  orgName,
  packetId,
  selectedCaseId = "DEAL-1045",
  narrativeMode = false,
}: {
  orgName: string;
  packetId: string;
  selectedCaseId?: string;
  narrativeMode?: boolean;
}) {
  const isReadySpotlightCase = selectedCaseId === "DEAL-1034";
  const [checklist] = useState<ChecklistItem[]>(
    isReadySpotlightCase
      ? seededChecklist.map((item) =>
          item.required ? { ...item, state: "complete" as const } : item,
        )
      : seededChecklist,
  );
  const [documents, setDocuments] = useState<PacketDocument[]>(
    isReadySpotlightCase
      ? seededDocuments.map((doc) => ({ ...doc, state: "ready" as const }))
      : seededDocuments,
  );
  const [versions] = useState<PacketVersion[]>(
    isReadySpotlightCase
      ? [
          ...seededVersions,
          {
            id: "PV-114",
            version: "v4",
            status: "approved",
            createdAt: "2026-03-28 12:20",
            author: "K. Patel",
            note: "Final legal conditions cleared. Packet approved for submission release.",
          },
        ]
      : seededVersions,
  );
  const [notes, setNotes] = useState<string[]>([
    "Counterparty asks for revised payment schedule; business-purpose memo update in progress.",
    "Transfer-window rationale drafted but still needs owner sign-off.",
  ]);
  const [draftNote, setDraftNote] = useState("");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const requiredChecklist = checklist.filter((item) => item.required);
  const requiredComplete = requiredChecklist.filter((item) => item.state === "complete").length;
  const requiredMissing = requiredChecklist.filter((item) => item.state !== "complete");
  const optionalComplete = checklist.filter((item) => !item.required && item.state === "complete").length;
  const checklistForDisplay = [...checklist].sort((a, b) => Number(b.required) - Number(a.required));
  const conditionalApprovals = seededApprovals.filter((stamp) =>
    stamp.status.toLowerCase().includes("conditions"),
  ).length;
  const authorityPosture =
    conditionalApprovals === 0 ? "cleared" : `${conditionalApprovals} conditional`;

  const confidence = Math.round(
    (requiredComplete / Math.max(1, requiredChecklist.length)) * 85 +
      (optionalComplete / Math.max(1, checklist.length - requiredChecklist.length)) * 15,
  );

  const confidenceState: "ready" | "watch" | "not-ready" =
    confidence >= 85 && requiredMissing.length === 0
      ? "ready"
      : confidence >= 65
        ? "watch"
        : "not-ready";

  const missingPrompts = useMemo(
    () =>
      requiredMissing.map(
        (item) => `${item.label} (owner: ${item.owner}, due: ${item.dueDate})`,
      ),
    [requiredMissing],
  );

  const docsByTag = useMemo(() => {
    const tags: EvidenceTag[] = [
      "Core Agreement",
      "Business Purpose Support",
      "Compensation Evidence",
      "Entity Verification",
      "Timing and Window Context",
      "Communications",
    ];
    return tags.map((tag) => ({
      tag,
      docs: documents.filter((doc) => doc.tag === tag),
    }));
  }, [documents]);

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const files = Array.from(event.dataTransfer.files || []);
    if (files.length === 0) return;

    const newDocs: PacketDocument[] = files.map((file) => ({
      id: crypto.randomUUID(),
      filename: file.name,
      sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      versionLabel: "v1",
      state: "processing",
      tag: "Communications",
      required: false,
    }));
    setDocuments((prev) => [...prev, ...newDocs]);
    setActionMessage(`${files.length} file(s) queued in packet uploads.`);
  }

  function handleInputFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    const newDocs: PacketDocument[] = files.map((file) => ({
      id: crypto.randomUUID(),
      filename: file.name,
      sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      versionLabel: "v1",
      state: "processing",
      tag: "Communications",
      required: false,
    }));
    setDocuments((prev) => [...prev, ...newDocs]);
    setActionMessage(`${files.length} file(s) added from local drive.`);
    event.currentTarget.value = "";
  }

  function updateTag(docId: string, tag: EvidenceTag) {
    setDocuments((prev) => prev.map((doc) => (doc.id === docId ? { ...doc, tag } : doc)));
  }

  function addInternalNote() {
    const note = draftNote.trim();
    if (!note) return;
    setNotes((prev) => [note, ...prev].slice(0, 10));
    setDraftNote("");
    setActionMessage("Internal packet note saved.");
  }

  function exportPacket() {
    setActionMessage("Clearance export requested. Submission bundle generation queued.");
  }

  function sharePacket() {
    setActionMessage("Secure packet handoff link issued to authorized reviewer (expires in 24h).");
  }

  return (
    <NbWorkflowScreen
      rightRail={
        <NbSidePanel
          title="AI packet sidecar"
          subtitle="Optional drafting support for summaries and next steps."
        >
          <p className="nb-mono mb-3">PACKET/{packetId} / ORG/{orgName.slice(0, 8).toUpperCase()}</p>
          <div className="space-y-3">
            <div className="rounded-md border border-slate-800 bg-slate-900/60 p-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">
                Packet summary draft
              </p>
              <p className="mt-1 text-sm text-slate-200">
                Packet contains core agreement, compensation support, and partial business-purpose
                logic. Entity-verification evidence is missing and blocks confident submission.
              </p>
            </div>
            <div className="rounded-md border border-slate-800 bg-slate-900/60 p-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">
                Suggested next steps
              </p>
              <ul className="mt-2 space-y-1 text-sm text-slate-200">
                {missingPrompts.length === 0 ? (
                  <li>- Required checklist complete. Packet ready for release controls.</li>
                ) : (
                  missingPrompts.map((prompt) => <li key={prompt}>- {prompt}</li>)
                )}
                <li>- Confirm final approval stamp from legal reviewer.</li>
                <li>- Export and archive packet version marker in activity log.</li>
              </ul>
            </div>
          </div>
        </NbSidePanel>
      }
    >
      <NbCard className="p-6" kicker="Evidence Packet" title="Submission packet verdict">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-300">
              Submission packet for <span className="font-medium text-slate-100">Arianna Cole</span>{" "}
              / Fuel Performance Endorsement Renewal
            </p>
            <p className="nb-mono mt-2">
              PACKET/{packetId} · CASE/{selectedCaseId} · VERSION/
              {versions[versions.length - 1]?.version ?? "v3"} · AUTHORITY/{authorityPosture.toUpperCase()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <NbStatusChip
              label={
                confidenceState === "ready"
                  ? "release eligible"
                  : confidenceState === "watch"
                    ? "control review"
                    : "release hold"
              }
              tone={
                confidenceState === "ready"
                  ? "success"
                  : confidenceState === "watch"
                    ? "warning"
                    : "danger"
              }
            />
            <span className="nb-mono">READINESS {confidence}%</span>
          </div>
        </div>
        <div
          className={`mt-4 rounded-lg border p-3 ${
            confidenceState === "ready"
              ? "border-emerald-700/80 bg-emerald-950/20"
              : "border-red-700/80 bg-red-950/25"
          }`}
        >
          <p
            className={`text-sm font-semibold ${
              confidenceState === "ready" ? "text-emerald-100" : "text-red-100"
            }`}
          >
            {confidenceState === "ready"
              ? "Release verdict: all required controls are complete and authority posture is clear."
              : `Release verdict: blocked until ${requiredMissing.length} required control${requiredMissing.length === 1 ? "" : "s"} clear and authority conditions are resolved.`}
          </p>
          <p
            className={`mt-1 text-xs ${
              confidenceState === "ready" ? "text-emerald-200/90" : "text-red-200/90"
            }`}
          >
            Readiness score weights required controls (85%) and supporting evidence (15%) for release eligibility.
          </p>
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          <div className="rounded-md border border-slate-800 bg-slate-900/40 p-3">
            <p className="nb-kicker">Required controls</p>
            <p className="mt-1 text-sm text-slate-100">
              {requiredComplete} of {requiredChecklist.length} complete
            </p>
          </div>
          <div
            className={`rounded-md border p-3 ${
              isReadySpotlightCase
                ? "border-emerald-800/60 bg-emerald-950/20"
                : "border-amber-800/60 bg-amber-950/20"
            }`}
          >
            <p className="nb-kicker">Release authority</p>
            <p className="mt-1 text-sm text-slate-100">
              {isReadySpotlightCase ? "All required sign-off cleared" : "Conditional sign-off remains"}
            </p>
          </div>
          <div
            className={`rounded-md border p-3 ${
              confidenceState === "ready"
                ? "border-emerald-800/60 bg-emerald-950/20"
                : "border-red-800/60 bg-red-950/20"
            }`}
          >
            <p className="nb-kicker">Release eligibility</p>
            <p className="mt-1 text-sm text-slate-100">
              {confidenceState === "ready" ? "Eligible for handoff" : "Blocked pending controls"}
            </p>
          </div>
        </div>
        {narrativeMode ? (
          <div className="mt-4 rounded-md border border-amber-800/60 bg-amber-950/20 p-3">
            <p className="nb-kicker text-amber-300">Narrative Focus: Next move</p>
            <p className="mt-1 text-sm text-amber-100">
              {isReadySpotlightCase
                ? `${selectedCaseId} is fully supported. Confidence and approvals align for immediate submission.`
                : `${selectedCaseId} needs complete entity verification and business-purpose support before confidence can move to ready.`}
            </p>
            <Link
              href={`/dashboard/approvals?narrative=1&case=${selectedCaseId}`}
              className="mt-2 inline-flex text-sm font-medium text-amber-200 hover:text-amber-100"
            >
              Continue to approvals trail -&gt;
            </Link>
          </div>
        ) : null}
      </NbCard>

      <section className="grid gap-4 lg:grid-cols-3">
        <NbCard className="p-4" title="Packet controls" kicker="Required controls">
          <ul className="space-y-2">
            {checklistForDisplay.map((item) => (
              <li key={item.id} className="rounded-md border border-slate-800 bg-slate-900/40 p-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <NbStatusChip label={chipLabel(item.state)} tone={stateTone(item.state)} />
                  <NbStatusChip label={item.required ? "required" : "optional"} tone="neutral" />
                </div>
                <p className="mt-2 text-sm text-slate-100">{item.label}</p>
                <p className="nb-mono mt-1">
                  OWNER/{item.owner} / DUE/{formatDemoDate(item.dueDate)}
                </p>
              </li>
            ))}
          </ul>
        </NbCard>

        <NbCard className="p-4" title="Blocking release gaps" kicker="Clear before handoff">
          {requiredMissing.length === 0 ? (
            <p className="text-sm text-emerald-300">
              No required release blockers remain. Packet controls are complete for handoff.
            </p>
          ) : (
            <ul className="space-y-2">
              {requiredMissing.map((item) => (
                <li
                  key={item.id}
                  className="rounded-md border border-red-700/70 bg-red-950/35 p-3"
                >
                  <p className="text-sm font-medium text-red-100">{item.label}</p>
                  <p className="nb-mono mt-1 text-red-200">
                    {item.id} / OWNER {item.owner} / DUE {formatDemoDate(item.dueDate)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </NbCard>

        <NbCard className="p-4" title="Release authority" kicker="Approval posture">
          <div className="mb-3 rounded-md border border-slate-800 bg-slate-900/45 p-2.5">
            <p className="nb-kicker">Authority posture</p>
            <p className="mt-1 text-sm text-slate-100">
              {conditionalApprovals === 0
                ? "All active stamps clear release controls."
                : `${conditionalApprovals} conditional stamp${conditionalApprovals === 1 ? "" : "s"} still constrain release.`}
            </p>
          </div>
          <ul className="space-y-2">
            {seededApprovals.map((stamp) => (
              <li key={stamp.id} className="rounded-md border border-slate-800 bg-slate-900/40 p-2.5">
                <div className="flex items-center gap-2">
                  <NbStatusChip
                    label={chipLabel(stamp.status)}
                    tone={stamp.status.includes("conditions") ? "warning" : "success"}
                  />
                  <span className="nb-mono">{stamp.id}</span>
                </div>
                <p className="mt-1 text-sm text-slate-100">
                  {stamp.role}: {stamp.signer}
                </p>
                <p className="nb-mono mt-1">{formatDemoTimestamp(stamp.at)} / AUTHORITY STAMP</p>
              </li>
            ))}
          </ul>
        </NbCard>
      </section>

      <NbCard className="p-6" title="Evidence ingest" kicker="Source files">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-6 text-center transition ${
            dragging
              ? "border-sky-500 bg-sky-950/20"
              : "border-slate-700 bg-slate-900/30"
          }`}
        >
          <p className="text-sm font-medium text-slate-100">
            Drop documents into packet
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Upload contracts, memos, valuation support, and communication evidence.
          </p>
          <label className="mt-4 inline-flex cursor-pointer rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-slate-500 hover:text-white">
            Select files
            <input type="file" multiple className="hidden" onChange={handleInputFiles} />
          </label>
        </div>

        <div className="mt-4 space-y-2">
          {documents.map((doc) => (
            <div key={doc.id} className="grid gap-2 rounded-lg border border-slate-800 bg-slate-900/35 p-2 md:grid-cols-[1fr_230px]">
              <NbFileRow
                filename={doc.filename}
                sizeLabel={doc.sizeLabel}
                versionLabel={doc.versionLabel}
                state={doc.state}
              />
              <label className="text-xs text-slate-400">
                Evidence tag
                <select
                  value={doc.tag}
                  onChange={(event) => updateTag(doc.id, event.target.value as EvidenceTag)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                >
                  {[
                    "Core Agreement",
                    "Business Purpose Support",
                    "Compensation Evidence",
                    "Entity Verification",
                    "Timing and Window Context",
                    "Communications",
                  ].map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))}
        </div>
      </NbCard>

      <section className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <NbCard tone="paper" className="p-6" title="Submission packet object" kicker="Evidentiary index">
          <div className="mb-3 rounded-md border border-stone-300 bg-[#fffdf8] px-3 py-2">
            <p className="font-mono text-xs text-stone-600">
              PACKET/{packetId} · CASE/{selectedCaseId} · VERSION/
              {versions[versions.length - 1]?.version ?? "v3"}
            </p>
          </div>
          <div className="space-y-3">
            {docsByTag.map((section, idx) => (
              <div
                key={section.tag}
                className="rounded-lg border border-stone-300 bg-[#fffdf8] p-3"
                style={{ transform: `translateY(${idx * 2}px)` }}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-stone-800">{section.tag}</p>
                  <span className="font-mono text-xs text-stone-500">
                    {section.docs.length} doc{section.docs.length === 1 ? "" : "s"} / SECTION {idx + 1}
                  </span>
                </div>
                {section.docs.length === 0 ? (
                  <p className="mt-1 text-xs text-stone-500">No evidence assigned to this section.</p>
                ) : (
                  <ul className="mt-2 space-y-1">
                    {section.docs.map((doc) => (
                      <li key={doc.id} className="text-sm text-stone-700">
                        {doc.filename}
                        <span className="ml-2 font-mono text-xs text-stone-500">
                          {doc.id} · {doc.versionLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </NbCard>

        <NbCard className="p-6" title="Packet lineage" kicker="Version authority trail">
          <ul className="space-y-2">
            {versions.map((version) => (
              <li key={version.id} className="rounded-md border border-slate-800 bg-slate-900/40 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <NbStatusChip label={version.version} tone="neutral" mono />
                  <NbStatusChip label={chipLabel(version.status)} tone={versionTone(version.status)} />
                </div>
                <p className="mt-1 text-sm text-slate-200">{version.note}</p>
                <p className="nb-mono mt-1">
                  {formatDemoTimestamp(version.createdAt)} / AUTHOR/{version.author} / RECORD {version.id}
                </p>
              </li>
            ))}
          </ul>
        </NbCard>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <NbCard className="p-5" title="Internal notes" kicker="Working context">
          <div className="space-y-2">
            {notes.map((note) => (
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
              placeholder="Add internal packet note..."
              className="w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600"
            />
            <button
              type="button"
              onClick={addInternalNote}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-slate-100"
            >
              Save note
            </button>
          </div>
        </NbCard>

        <NbCard className="p-6" title="Release controls" kicker="Submission bundle handoff">
          <p className="text-sm text-slate-300">
            Finalize a controlled submission bundle and execute authorized packet handoff.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportPacket}
              className="rounded-md bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-950 hover:bg-white"
            >
              Generate clearance export
            </button>
            <button
              type="button"
              onClick={sharePacket}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-slate-500 hover:text-white"
            >
              Create secure packet handoff
            </button>
          </div>
          <p className="nb-mono mt-4">
            READINESS/{confidence}% / REQUIRED/{requiredComplete}-{requiredChecklist.length} / STATE/
            {confidenceState.toUpperCase()}
          </p>
          {actionMessage ? (
            <p className="mt-3 rounded-md border border-sky-900/60 bg-sky-950/20 px-3 py-2 text-sm text-sky-200">
              {actionMessage}
            </p>
          ) : null}
        </NbCard>
      </section>
    </NbWorkflowScreen>
  );
}

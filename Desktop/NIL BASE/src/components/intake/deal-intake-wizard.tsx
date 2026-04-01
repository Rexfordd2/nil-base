"use client";

import { type ReactNode, useMemo, useState, useTransition } from "react";
import { NbCard, NbStatusChip } from "@/components/design-system";

type IntakeStartResult = {
  ok: boolean;
  redirectTo?: string;
  error?: string;
  warnings?: string[];
};

interface IntakeDraftDocument {
  id: string;
  file: File;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  documentType: string;
}

interface IntakeDraftData {
  athleteFirstName: string;
  athleteLastName: string;
  athleteSport: string;
  athletePosition: string;
  athleteDob: string;
  repName: string;
  repRole: string;
  repEmail: string;
  repPhone: string;
  schoolName: string;
  rosterStatus: string;
  transferStatus: string;
  transferWindowContext: string;
  counterpartyName: string;
  counterpartyType: string;
  associatedEntityName: string;
  associatedEntityRelation: string;
  dealTitle: string;
  dealCategory: string;
  compensationStructure: string;
  compensationValue: string;
  businessPurpose: string;
  startDate: string;
  endDate: string;
  reviewDueDate: string;
  recruitingWindowContext: string;
}

const defaultDraft: IntakeDraftData = {
  athleteFirstName: "",
  athleteLastName: "",
  athleteSport: "",
  athletePosition: "",
  athleteDob: "",
  repName: "",
  repRole: "Primary representative",
  repEmail: "",
  repPhone: "",
  schoolName: "",
  rosterStatus: "Active roster",
  transferStatus: "No transfer activity",
  transferWindowContext: "",
  counterpartyName: "",
  counterpartyType: "",
  associatedEntityName: "",
  associatedEntityRelation: "",
  dealTitle: "",
  dealCategory: "ENDORSEMENT",
  compensationStructure: "",
  compensationValue: "",
  businessPurpose: "",
  startDate: "",
  endDate: "",
  reviewDueDate: "",
  recruitingWindowContext: "",
};

const stepTitles = [
  "Athlete and representation profile",
  "School, roster, and transfer context",
  "Counterparty and associated-entity structure",
  "Deal economics and business purpose",
  "Timing, deadlines, and sensitivity windows",
  "Supporting evidence intake",
  "Readiness review and case start",
] as const;

const REQUIRED_FIELD_KEYS: Array<keyof IntakeDraftData> = [
  "athleteFirstName",
  "athleteLastName",
  "athleteSport",
  "repName",
  "repEmail",
  "schoolName",
  "counterpartyName",
  "dealTitle",
  "dealCategory",
  "businessPurpose",
  "reviewDueDate",
];

const frictionFieldConfig: Array<{ key: keyof IntakeDraftData; label: string }> = [
  { key: "counterpartyType", label: "Counterparty type" },
  { key: "associatedEntityRelation", label: "Associated-entity relation" },
  { key: "transferWindowContext", label: "Transfer window context" },
  { key: "businessPurpose", label: "Business purpose narrative" },
  { key: "recruitingWindowContext", label: "Recruiting / transfer timing context" },
];

const documentTypeOptions = [
  "Term Sheet",
  "Draft Contract",
  "Counterparty Redline",
  "Compliance Memo",
  "Business Purpose Support",
  "Communication Evidence",
  "Other",
] as const;

function pickMissingFields(data: IntakeDraftData): string[] {
  return REQUIRED_FIELD_KEYS.filter((key) => !data[key].trim()).map((key) => key);
}

function labelForField(field: keyof IntakeDraftData): string {
  const labels: Record<keyof IntakeDraftData, string> = {
    athleteFirstName: "Athlete first name",
    athleteLastName: "Athlete last name",
    athleteSport: "Athlete sport",
    athletePosition: "Athlete position",
    athleteDob: "Athlete date of birth",
    repName: "Representative name",
    repRole: "Representative role",
    repEmail: "Representative email",
    repPhone: "Representative phone",
    schoolName: "School",
    rosterStatus: "Roster status",
    transferStatus: "Transfer status",
    transferWindowContext: "Transfer window context",
    counterpartyName: "Counterparty name",
    counterpartyType: "Counterparty type",
    associatedEntityName: "Associated entity",
    associatedEntityRelation: "Associated-entity relation",
    dealTitle: "Deal title",
    dealCategory: "Deal category",
    compensationStructure: "Compensation structure",
    compensationValue: "Compensation value",
    businessPurpose: "Business purpose",
    startDate: "Start date",
    endDate: "End date",
    reviewDueDate: "Review due date",
    recruitingWindowContext: "Recruiting/transfer context",
  };
  return labels[field];
}

function buildReadinessScore(
  data: IntakeDraftData,
  docs: IntakeDraftDocument[],
): { percent: number; missing: string[]; frictionGaps: string[] } {
  const missing = pickMissingFields(data);
  const frictionGaps = frictionFieldConfig
    .filter((item) => !data[item.key].trim())
    .map((item) => item.label);

  const requiredCompleted = REQUIRED_FIELD_KEYS.length - missing.length;
  const requiredPercent = Math.round((requiredCompleted / REQUIRED_FIELD_KEYS.length) * 80);
  const docsPercent = docs.length > 0 ? 20 : 0;
  const percent = Math.min(100, requiredPercent + docsPercent);

  return { percent, missing, frictionGaps };
}

export function DealIntakeWizard({
  orgName,
  onStartReview,
  narrativeMode = false,
}: {
  orgName: string;
  onStartReview: (formData: FormData) => Promise<IntakeStartResult>;
  narrativeMode?: boolean;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState<IntakeDraftData>(defaultDraft);
  const [documents, setDocuments] = useState<IntakeDraftDocument[]>([]);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitWarnings, setSubmitWarnings] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();

  const readiness = useMemo(() => buildReadinessScore(draft, documents), [draft, documents]);

  function updateField<K extends keyof IntakeDraftData>(key: K, value: IntakeDraftData[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function handleSaveDraft() {
    const payload = {
      draft,
      documents: documents.map((doc) => ({
        id: doc.id,
        filename: doc.filename,
        sizeBytes: doc.sizeBytes,
        mimeType: doc.mimeType,
        documentType: doc.documentType,
      })),
      savedAtIso: new Date().toISOString(),
    };
    localStorage.setItem("nilbase.intakeDraft.v1", JSON.stringify(payload));
    setLastSavedAt(
      new Date(payload.savedAtIso).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
  }

  function handleLoadDraft() {
    const raw = localStorage.getItem("nilbase.intakeDraft.v1");
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as {
        draft?: IntakeDraftData;
        savedAtIso?: string;
      };
      if (parsed.draft) {
        setDraft({ ...defaultDraft, ...parsed.draft });
      }
      if (parsed.savedAtIso) {
        setLastSavedAt(
          new Date(parsed.savedAtIso).toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      }
    } catch {
      // Ignore corrupt local draft payload and keep the form usable.
    }
  }

  function loadDemoNarrativeDraft() {
    setDraft({
      ...defaultDraft,
      athleteFirstName: "Arianna",
      athleteLastName: "Cole",
      athleteSport: "Women's Basketball",
      athletePosition: "Guard",
      repName: "Reese Salinas",
      repRole: "Lead Representative",
      repEmail: "reese@salinasrep.co",
      repPhone: "(512) 555-0112",
      schoolName: "Florida State",
      rosterStatus: "Active roster",
      transferStatus: "Committed transfer",
      transferWindowContext:
        "Transfer context updated this week; include continuity support before submission.",
      counterpartyName: "AthleteFuel Collective",
      counterpartyType: "Collective",
      associatedEntityName: "AF Operations Holdings",
      associatedEntityRelation: "Affiliate payment operator",
      dealTitle: "Fuel Performance Endorsement Renewal",
      dealCategory: "ASSOCIATED_ENTITY",
      compensationStructure: "HYBRID",
      compensationValue: "75000",
      businessPurpose:
        "Renewed campaign for branded content, events, and performance activations with measurable deliverables and approval checkpoints.",
      startDate: "2026-03-28",
      endDate: "2026-08-30",
      reviewDueDate: "2026-03-30",
      recruitingWindowContext:
        "Execution requested during transfer-sensitive period; attach timing memo and advisor attestation.",
    });
    setStepIndex(0);
  }

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const nextDocs = Array.from(fileList).map((file) => ({
      id: crypto.randomUUID(),
      file,
      filename: file.name,
      sizeBytes: file.size,
      mimeType: file.type || "application/octet-stream",
      documentType: "Draft Contract",
    }));
    setDocuments((prev) => [...prev, ...nextDocs]);
  }

  function handleRemoveDocument(docId: string) {
    setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
  }

  function handleStartReview() {
    setSubmitError(null);
    setSubmitWarnings([]);

    const formData = new FormData();
    for (const [key, value] of Object.entries(draft)) {
      formData.append(key, value);
    }
    formData.append(
      "documentTagsJson",
      JSON.stringify(
        documents.map((doc) => ({
          id: doc.id,
          filename: doc.filename,
          sizeBytes: doc.sizeBytes,
          mimeType: doc.mimeType,
          documentType: doc.documentType,
        })),
      ),
    );
    for (const doc of documents) {
      formData.append("documents", doc.file, doc.filename);
      formData.append(`documentType:${doc.filename}`, doc.documentType);
    }

    startTransition(async () => {
      const result = await onStartReview(formData);
      if (!result.ok) {
        setSubmitError(result.error ?? "Unable to start review.");
        setSubmitWarnings(result.warnings ?? []);
        return;
      }
      if (result.warnings && result.warnings.length > 0) {
        setSubmitWarnings(result.warnings);
      }
      if (result.redirectTo) {
        window.location.href = result.redirectTo;
      }
    });
  }

  const canStartReview = readiness.missing.length === 0 && readiness.percent >= 80 && !isPending;

  return (
    <div className="grid gap-5 xl:grid-cols-[220px_minmax(0,1fr)_320px]">
      <aside className="nb-panel p-4">
        <p className="nb-kicker">Intake stages</p>
        <ol className="mt-3 space-y-2">
          {stepTitles.map((title, idx) => (
            <li key={title}>
              <button
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`w-full rounded-md border px-2 py-2 text-left text-sm transition ${
                  stepIndex === idx
                    ? "border-slate-600 bg-slate-900 text-slate-100"
                    : "border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <span className="nb-mono mr-2">{idx + 1}</span>
                {title}
              </button>
            </li>
          ))}
        </ol>
      </aside>

      <div className="space-y-4">
        <NbCard
          className="p-5"
          title={stepTitles[stepIndex] ?? stepTitles[0]}
          kicker="Structured intake workflow"
          actions={
            <div className="flex items-center gap-2">
              {narrativeMode ? (
                <button
                  type="button"
                  onClick={loadDemoNarrativeDraft}
                  className="rounded-md border border-sky-700 px-2.5 py-1 text-xs font-medium text-sky-300 hover:border-sky-500 hover:text-sky-100"
                >
                  Load demo case
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleSaveDraft}
                className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-slate-100"
              >
                Save draft
              </button>
              <button
                type="button"
                onClick={handleLoadDraft}
                className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-slate-100"
              >
                Load draft
              </button>
            </div>
          }
        >
          <p className="text-sm text-slate-400">
            Organization: <span className="text-slate-200">{orgName}</span>
            {lastSavedAt ? <span className="nb-mono ml-3">LAST SAVED {lastSavedAt}</span> : null}
          </p>

          {stepIndex === 0 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="Athlete first name" required>
                <Input
                  value={draft.athleteFirstName}
                  onChange={(value) => updateField("athleteFirstName", value)}
                />
              </Field>
              <Field label="Athlete last name" required>
                <Input
                  value={draft.athleteLastName}
                  onChange={(value) => updateField("athleteLastName", value)}
                />
              </Field>
              <Field label="Sport" required>
                <Input value={draft.athleteSport} onChange={(value) => updateField("athleteSport", value)} />
              </Field>
              <Field label="Position">
                <Input value={draft.athletePosition} onChange={(value) => updateField("athletePosition", value)} />
              </Field>
              <Field label="Date of birth">
                <Input type="date" value={draft.athleteDob} onChange={(value) => updateField("athleteDob", value)} />
              </Field>
              <Field label="Representative name" required>
                <Input value={draft.repName} onChange={(value) => updateField("repName", value)} />
              </Field>
              <Field label="Representative role">
                <Input value={draft.repRole} onChange={(value) => updateField("repRole", value)} />
              </Field>
              <Field label="Representative email" required>
                <Input type="email" value={draft.repEmail} onChange={(value) => updateField("repEmail", value)} />
              </Field>
              <Field label="Representative phone">
                <Input value={draft.repPhone} onChange={(value) => updateField("repPhone", value)} />
              </Field>
            </div>
          )}

          {stepIndex === 1 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="Current school / institution" required>
                <Input value={draft.schoolName} onChange={(value) => updateField("schoolName", value)} />
              </Field>
              <Field label="Roster status">
                <Select
                  value={draft.rosterStatus}
                  onChange={(value) => updateField("rosterStatus", value)}
                  options={["Active roster", "Practice squad", "Redshirt", "Unavailable"]}
                />
              </Field>
              <Field label="Transfer status">
                <Select
                  value={draft.transferStatus}
                  onChange={(value) => updateField("transferStatus", value)}
                  options={[
                    "No transfer activity",
                    "Portal entry active",
                    "Committed transfer",
                    "Graduate transfer",
                  ]}
                />
              </Field>
              <Field label="Transfer window context">
                <Input
                  value={draft.transferWindowContext}
                  onChange={(value) => updateField("transferWindowContext", value)}
                  placeholder="Dead period, active portal window, compliance notes"
                />
              </Field>
            </div>
          )}

          {stepIndex === 2 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="Counterparty legal name" required>
                <Input
                  value={draft.counterpartyName}
                  onChange={(value) => updateField("counterpartyName", value)}
                />
              </Field>
              <Field label="Counterparty type">
                <Input
                  value={draft.counterpartyType}
                  onChange={(value) => updateField("counterpartyType", value)}
                  placeholder="Brand, collective, agency, associated entity"
                />
              </Field>
              <Field label="Associated entity (if any)">
                <Input
                  value={draft.associatedEntityName}
                  onChange={(value) => updateField("associatedEntityName", value)}
                  placeholder="Entity that is not the direct counterparty"
                />
              </Field>
              <Field label="Associated-entity relation">
                <Input
                  value={draft.associatedEntityRelation}
                  onChange={(value) => updateField("associatedEntityRelation", value)}
                  placeholder="Ownership/control/affiliate relationship"
                />
              </Field>
            </div>
          )}

          {stepIndex === 3 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="Deal title" required>
                <Input value={draft.dealTitle} onChange={(value) => updateField("dealTitle", value)} />
              </Field>
              <Field label="Deal category" required>
                <Select
                  value={draft.dealCategory}
                  onChange={(value) => updateField("dealCategory", value)}
                  options={[
                    "ENDORSEMENT",
                    "APPEARANCE",
                    "SOCIAL_MEDIA",
                    "LICENSING",
                    "ASSOCIATED_ENTITY",
                    "OTHER",
                  ]}
                />
              </Field>
              <Field label="Compensation structure">
                <Select
                  value={draft.compensationStructure}
                  onChange={(value) => updateField("compensationStructure", value)}
                  options={["", "FLAT_FEE", "ROYALTY", "EQUITY", "IN_KIND", "HYBRID"]}
                />
              </Field>
              <Field label="Compensation value (USD)">
                <Input
                  type="number"
                  value={draft.compensationValue}
                  onChange={(value) => updateField("compensationValue", value)}
                  placeholder="0.00"
                />
              </Field>
              <div className="md:col-span-2">
                <Field label="Business purpose" required>
                  <Textarea
                    value={draft.businessPurpose}
                    onChange={(value) => updateField("businessPurpose", value)}
                    placeholder="Why this arrangement exists and what legitimate services/outputs are expected."
                  />
                </Field>
              </div>
            </div>
          )}

          {stepIndex === 4 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="Start date">
                <Input type="date" value={draft.startDate} onChange={(value) => updateField("startDate", value)} />
              </Field>
              <Field label="End date">
                <Input type="date" value={draft.endDate} onChange={(value) => updateField("endDate", value)} />
              </Field>
              <Field label="Review due date" required>
                <Input
                  type="date"
                  value={draft.reviewDueDate}
                  onChange={(value) => updateField("reviewDueDate", value)}
                />
              </Field>
              <Field label="Recruiting / transfer context">
                <Input
                  value={draft.recruitingWindowContext}
                  onChange={(value) => updateField("recruitingWindowContext", value)}
                  placeholder="Portal timing, visit windows, compliance constraints"
                />
              </Field>
            </div>
          )}

          {stepIndex === 5 && (
            <div className="mt-4 space-y-3">
              <Field label="Upload supporting documents">
                <input
                  type="file"
                  multiple
                  onChange={(event) => handleFilesSelected(event.target.files)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300"
                />
              </Field>
              <p className="text-xs text-slate-500">
                Tag each file by evidence type to reduce review friction and speed packet assembly.
              </p>
              {documents.length === 0 ? (
                <div className="rounded-md border border-dashed border-slate-700 px-4 py-6 text-center text-sm text-slate-500">
                  No supporting files yet. Add at least one source document to increase readiness.
                </div>
              ) : (
                <ul className="space-y-2">
                  {documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="grid grid-cols-1 gap-2 rounded-md border border-slate-800 bg-slate-900/40 px-3 py-2 md:grid-cols-[1fr_220px_auto]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm text-slate-100">{doc.filename}</p>
                        <p className="nb-mono mt-0.5">
                          {(doc.sizeBytes / 1024).toFixed(1)} KB / {doc.mimeType}
                        </p>
                      </div>
                      <select
                        value={doc.documentType}
                        onChange={(event) =>
                          setDocuments((prev) =>
                            prev.map((item) =>
                              item.id === doc.id
                                ? { ...item, documentType: event.target.value }
                                : item,
                            ),
                          )
                        }
                        className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                      >
                        {documentTypeOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemoveDocument(doc.id)}
                        className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500 hover:text-slate-100"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {stepIndex === 6 && (
            <div className="mt-4 space-y-4">
              <div className="rounded-md border border-slate-800 bg-slate-900/40 p-4">
                <p className="text-sm font-semibold text-slate-100">Case summary</p>
                <p className="mt-1 text-sm text-slate-300">
                  {draft.athleteFirstName || "Athlete"} {draft.athleteLastName || ""}
                  {" / "}
                  {draft.dealTitle || "Untitled deal"}
                </p>
                <p className="nb-mono mt-2">
                  SCHOOL/{draft.schoolName || "UNSET"} / COUNTERPARTY/
                  {draft.counterpartyName || "UNSET"}
                </p>
              </div>

              <div className="rounded-md border border-slate-800 bg-slate-900/40 p-4">
                <p className="text-sm font-semibold text-slate-100">Readiness indicator</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      readiness.percent >= 80
                        ? "bg-emerald-500"
                        : readiness.percent >= 60
                          ? "bg-amber-500"
                          : "bg-red-500"
                    }`}
                    style={{ width: `${readiness.percent}%` }}
                  />
                </div>
                <p className="mt-2 text-sm text-slate-300">{readiness.percent}% intake readiness</p>
                {canStartReview ? (
                  <p className="mt-2 rounded-md border border-emerald-800/60 bg-emerald-950/20 px-2 py-1 text-xs text-emerald-200">
                    Case is ready to start risk review.
                  </p>
                ) : null}
              </div>
              {narrativeMode ? (
                <div className="rounded-md border border-sky-800/60 bg-sky-950/20 p-4">
                  <p className="nb-kicker text-sky-300">Narrative Focus: What happens next</p>
                  <p className="mt-1 text-sm text-sky-100">
                    After review starts, this case moves into risk triage for compensation logic,
                    entity-control evidence, and timing rationale before packet submission.
                  </p>
                </div>
              ) : null}

              <button
                type="button"
                onClick={handleStartReview}
                disabled={!canStartReview}
                className={`w-full rounded-md px-4 py-3 text-sm font-semibold uppercase tracking-[0.08em] ${
                  canStartReview
                    ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                    : "cursor-not-allowed bg-slate-700 text-slate-400"
                }`}
              >
                {isPending ? "Starting review..." : "Start review"}
              </button>

              {submitError ? (
                <p className="rounded-md border border-red-800 bg-red-950/50 px-3 py-2 text-sm text-red-300">
                  {submitError}
                </p>
              ) : null}
              {submitWarnings.length > 0 ? (
                <ul className="rounded-md border border-amber-800 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
                  {submitWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}

          <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
              disabled={stepIndex === 0}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                stepIndex === 0
                  ? "cursor-not-allowed border-slate-800 text-slate-600"
                  : "border-slate-700 text-slate-300 hover:border-slate-500 hover:text-slate-100"
              }`}
            >
              Previous
            </button>
            <p className="nb-mono">
              STEP {stepIndex + 1} / {stepTitles.length}
            </p>
            <button
              type="button"
              onClick={() => setStepIndex((prev) => Math.min(stepTitles.length - 1, prev + 1))}
              disabled={stepIndex === stepTitles.length - 1}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                stepIndex === stepTitles.length - 1
                  ? "cursor-not-allowed border-slate-800 text-slate-600"
                  : "border-slate-700 text-slate-300 hover:border-slate-500 hover:text-slate-100"
              }`}
            >
              Next
            </button>
          </div>
        </NbCard>
      </div>

      <aside className="space-y-4">
        <NbCard title="Readiness" kicker="Lightweight indicator" className="p-4">
          <p className="text-2xl font-semibold text-slate-100">{readiness.percent}%</p>
          <p className="mt-1 text-sm text-slate-400">Minimum 80% and zero required gaps to start review.</p>
        </NbCard>

        <NbCard title="Missing information" kicker="Required" className="p-4">
          {readiness.missing.length === 0 ? (
            <div className="space-y-2">
              <NbStatusChip label="complete" tone="success" />
              <p className="text-xs text-emerald-200">Required intake fields are fully covered.</p>
            </div>
          ) : (
            <ul className="space-y-1">
              {readiness.missing.map((field) => (
                <li key={field} className="text-sm text-red-300">
                  - {labelForField(field as keyof IntakeDraftData)}
                </li>
              ))}
            </ul>
          )}
        </NbCard>

        <NbCard title="Common friction fields" kicker="Review blockers" className="p-4">
          {readiness.frictionGaps.length === 0 ? (
            <div className="space-y-2">
              <NbStatusChip label="covered" tone="success" />
              <p className="text-xs text-emerald-200">No common review blockers detected.</p>
            </div>
          ) : (
            <ul className="space-y-1">
              {readiness.frictionGaps.map((gap) => (
                <li key={gap} className="text-sm text-amber-300">
                  - {gap}
                </li>
              ))}
            </ul>
          )}
        </NbCard>

        <NbCard title="Document readiness" kicker="Upload + tagging" className="p-4">
          <p className="text-sm text-slate-300">
            {documents.length === 0
              ? "No supporting documents selected."
              : `${documents.length} document(s) selected with type tags.`}
          </p>
          <p className="nb-mono mt-2">DOC-TAG COVERAGE / {documents.length}</p>
        </NbCard>
      </aside>
    </div>
  );
}

function Field({
  label,
  required = false,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium uppercase tracking-[0.08em] text-slate-400">
        {label}
        {required ? <span className="ml-1 text-red-400">*</span> : null}
      </span>
      {children}
    </label>
  );
}

function Input({
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: "text" | "email" | "date" | "number";
}) {
  return (
    <input
      value={value}
      type={type}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-slate-500 focus:outline-none"
    />
  );
}

function Textarea({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <textarea
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      rows={3}
      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-slate-500 focus:outline-none"
    />
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-slate-500 focus:outline-none"
    >
      {options.map((option) => (
        <option key={option} value={option}>
          {option || "Not set"}
        </option>
      ))}
    </select>
  );
}

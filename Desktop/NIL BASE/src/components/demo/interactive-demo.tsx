"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEMO_BANNER,
  DEMO_STORAGE_KEY,
  activeScenario,
  analysisFor,
  createInitialBundle,
  evidencePacket,
  loadDemoBundle,
  reduceDemo,
  tasksForRole,
  workflowLabel,
  type DemoBundle,
  type DemoRole,
  type DemoScenarioId,
} from "@/lib/demo/interactive-session";
import type { DealTermsInput } from "@/modules/nil-guidance";

const SCENARIOS: Array<{ id: DemoScenarioId; label: string }> = [
  { id: "ca-high-school", label: "California high-school athlete and parent" },
  { id: "ncaa-di", label: "NCAA Division I athlete" },
  { id: "brand-review", label: "Brand, representative, and compliance" },
];

const ROLES: Array<{ id: DemoRole; label: string }> = [
  { id: "athlete", label: "Athlete" },
  { id: "parent", label: "Parent" },
  { id: "brand", label: "Brand" },
  { id: "representative", label: "Representative" },
  { id: "compliance", label: "Compliance" },
];

export function InteractiveDemo() {
  const [bundle, setBundle] = useState<DemoBundle>(createInitialBundle);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"deal" | "tasks" | "packet" | "deliverables" | "payments" | "history">("deal");
  const [revisionDraft, setRevisionDraft] = useState("What product is being promoted, and will any photo show the school?");
  const [responseDraft, setResponseDraft] = useState("");
  const [proofDraft, setProofDraft] = useState("");
  const [officialReference, setOfficialReference] = useState("");
  const [officialNote, setOfficialNote] = useState("");
  const [officialAttestation, setOfficialAttestation] = useState(false);

  useEffect(() => {
    const saved = loadDemoBundle(window.sessionStorage.getItem(DEMO_STORAGE_KEY));
    setBundle(saved);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    window.sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(bundle));
  }, [bundle, ready]);

  const scenario = activeScenario(bundle);
  const analysis = useMemo(() => analysisFor(scenario), [scenario]);
  const roleTasks = tasksForRole(scenario, analysis);
  const packet = evidencePacket(scenario, analysis);

  function dispatch(action: Parameters<typeof reduceDemo>[1]) {
    setBundle((current) => reduceDemo(current, action));
  }

  function updateTerms(patch: Partial<DealTermsInput>) {
    dispatch({ type: "update-terms", terms: patch });
  }

  if (!ready) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">
        <p className="text-sm text-slate-300">Loading the simulated demo…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-4 sm:py-6">
      <p
        role="status"
        className="rounded-md border border-amber-500/70 bg-amber-950 px-3 py-2 text-center text-xs font-semibold tracking-wide text-amber-100"
      >
        {DEMO_BANNER}
      </p>

      <section className="nb-panel space-y-3">
        <p className="nb-kicker">Public demo</p>
        <h1 className="text-2xl font-semibold">Try a fictional NIL review</h1>
        <p className="max-w-3xl text-sm text-slate-300">
          Pick a scenario and a role. Edits stay in this browser tab. They do not create an account, open a real athlete record, file NIL Go, or send a payment.
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Demo scenario">
          {SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={choiceClass(scenario.id === item.id)}
              onClick={() => dispatch({ type: "select-scenario", scenarioId: item.id })}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Simulated role">
          {ROLES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={scenario.role === item.id}
              className={choiceClass(scenario.role === item.id)}
              onClick={() => dispatch({ type: "select-role", role: item.id })}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400">Changing role only changes this simulation. It does not sign you in or bypass authorization.</p>
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <article className="nb-panel space-y-3">
          <p className="nb-kicker" data-testid="scenario-title">{scenarioTitle(scenario.id)}</p>
          <h2 className="text-lg font-semibold">{scenario.people.map((person) => person.name).join(" · ")}</h2>
          <p className="text-sm text-slate-300">{scenario.narrative}</p>
          <p className="text-sm">
            Workflow: <strong data-testid="workflow-status">{workflowLabel(scenario.workflowStatus)}</strong>
          </p>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <Info label="Pathway" value={scenario.profile.pathway.replaceAll("_", " ")} />
            <Info label="School" value={scenario.profile.schoolName} />
            <Info label="Age" value={scenario.profile.ageBand.replaceAll("_", " ")} />
            <Info label="Jurisdiction" value={scenario.profile.jurisdiction} />
          </dl>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Demo sections">
            {(
              [
                ["deal", "Deal"],
                ["tasks", "Tasks"],
                ["packet", "Evidence packet"],
                ["deliverables", "Deliverables"],
                ["payments", "Payments and tax"],
                ["history", "History"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={choiceClass(tab === id)} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>

          {tab === "deal" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Counterparty" value={scenario.terms.counterpartyName} onChange={(value) => updateTerms({ counterpartyName: value, payerName: value })} />
              <Field label="Product or service" value={scenario.terms.productOrService} onChange={(value) => updateTerms({ productOrService: value })} />
              <MoneyField label="Cash compensation" value={scenario.terms.cashAmount} onChange={(value) => updateTerms({ cashAmount: value })} />
              <MoneyField label="Noncash value" value={scenario.terms.noncashValue} onChange={(value) => updateTerms({ noncashValue: value })} />
              <MoneyField label="Contingent value" value={scenario.terms.contingentValue} onChange={(value) => updateTerms({ contingentValue: value })} />
              <Field label="Payment timing" value={scenario.terms.paymentTiming} onChange={(value) => updateTerms({ paymentTiming: value })} />
              <Field label="Deliverables" value={scenario.terms.deliverables} onChange={(value) => updateTerms({ deliverables: value })} wide />
              <Field label="Business purpose" value={scenario.terms.businessPurpose} onChange={(value) => updateTerms({ businessPurpose: value })} wide />
              <SelectField
                label="School affiliation"
                value={scenario.terms.schoolAffiliation}
                options={[
                  ["unknown", "Unknown"],
                  ["none", "No school name, marks, or facility"],
                  ["uses_marks", "Uses school marks or identity"],
                  ["nonprofit_appearance", "Nonprofit appearance"],
                ]}
                onChange={(value) => updateTerms({ schoolAffiliation: value as DealTermsInput["schoolAffiliation"] })}
              />
              <SelectField
                label="Associated with the school"
                value={scenario.terms.associatedEntity}
                options={[
                  ["unknown", "Unknown"],
                  ["no", "No"],
                  ["yes", "Yes or not sure enough to rule out"],
                ]}
                onChange={(value) => updateTerms({ associatedEntity: value as DealTermsInput["associatedEntity"] })}
              />
              <Field label="Agreement date" value={scenario.terms.agreementDate ?? ""} onChange={(value) => updateTerms({ agreementDate: value || null })} />
              <Field label="Term length" value={scenario.terms.termLength} onChange={(value) => updateTerms({ termLength: value })} />
              <Field label="Media usage" value={scenario.terms.mediaUsage} onChange={(value) => updateTerms({ mediaUsage: value })} wide />
              <Field label="Exclusivity" value={scenario.terms.exclusivity} onChange={(value) => updateTerms({ exclusivity: value })} />
              <Field label="Content ownership" value={scenario.terms.contentOwnership} onChange={(value) => updateTerms({ contentOwnership: value })} />
              <Field label="Termination" value={scenario.terms.termination} onChange={(value) => updateTerms({ termination: value })} />
              <Field label="Image rights after the term" value={scenario.terms.imageRightsAfter} onChange={(value) => updateTerms({ imageRightsAfter: value })} />
              <Field label="Dispute resolution" value={scenario.terms.disputeResolution} onChange={(value) => updateTerms({ disputeResolution: value })} />
              <Field label="Disclosure plan" value={scenario.terms.disclosurePlan} onChange={(value) => updateTerms({ disclosurePlan: value })} wide />
              <SelectField
                label="Guardian review"
                value={scenario.terms.guardianReview}
                options={[
                  ["not_started", "Not started"],
                  ["requested", "Requested"],
                  ["complete", "Complete"],
                  ["not_required", "Not required"],
                ]}
                onChange={(value) => updateTerms({ guardianReview: value as DealTermsInput["guardianReview"] })}
              />
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={scenario.terms.writtenTermsOnFile}
                  onChange={(event) => updateTerms({ writtenTermsOnFile: event.target.checked })}
                />
                Written terms are in the file
              </label>
            </div>
          ) : null}

          {tab === "tasks" ? (
            <div className="space-y-3" data-testid="role-tasks">
              <h3 className="text-sm font-semibold">Tasks for the {scenario.role} view</h3>
              {roleTasks.length === 0 ? <p className="text-sm text-slate-400">No open checklist item is assigned to this role.</p> : null}
              <ul className="space-y-2">
                {roleTasks.map((task) => (
                  <li key={task.id} className="rounded-md border border-slate-800 p-3 text-sm">
                    <p className="font-medium">{task.label}</p>
                    <p className="text-xs text-slate-400">{task.done ? "Done in this simulation" : "Open"} · {task.owner}</p>
                    <p className="mt-1 text-slate-300">{task.detail}</p>
                  </li>
                ))}
              </ul>
              {scenario.role === "compliance" ? (
                <form
                  className="space-y-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    dispatch({ type: "request-revision", note: revisionDraft });
                  }}
                >
                  <label className="block text-sm" htmlFor="revision-note">Revision request</label>
                  <textarea id="revision-note" className="nb-input min-h-20 w-full" value={revisionDraft} onChange={(event) => setRevisionDraft(event.target.value)} />
                  <button className="nb-button" type="submit">Request revision</button>
                </form>
              ) : null}
              {scenario.revisionNote ? <p className="text-sm text-amber-200">Open request: {scenario.revisionNote}</p> : null}
              {scenario.revisionNote && scenario.role !== "compliance" ? (
                <form
                  className="space-y-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    dispatch({ type: "respond-revision", note: responseDraft });
                    setResponseDraft("");
                  }}
                >
                  <label className="block text-sm" htmlFor="response-note">Response</label>
                  <textarea id="response-note" className="nb-input min-h-20 w-full" value={responseDraft} onChange={(event) => setResponseDraft(event.target.value)} />
                  <button className="nb-button" type="submit">Submit response</button>
                </form>
              ) : null}
            </div>
          ) : null}

          {tab === "packet" ? (
            <div className="space-y-3 text-sm" data-testid="evidence-packet">
              <p>{packet.disclaimer}</p>
              <p>Completeness {packet.completenessPercent}%. Missing: {packet.missing.join(", ") || "none"}.</p>
              <ul className="space-y-2">
                {packet.evidence.map((item) => (
                  <li key={item.id} className="rounded-md border border-slate-800 p-2">
                    <p className="font-medium">{item.title}</p>
                    <p>{item.detail}</p>
                  </li>
                ))}
              </ul>
              <button className="nb-button" type="button" onClick={() => dispatch({ type: "generate-packet" })}>
                Generate evidence packet
              </button>
              {scenario.packetGeneratedAt ? (
                <pre className="overflow-x-auto rounded-md border border-slate-800 bg-slate-950 p-3 text-xs">{JSON.stringify(packet, null, 2)}</pre>
              ) : null}
            </div>
          ) : null}

          {tab === "deliverables" ? (
            <ul className="space-y-3">
              {scenario.deliverables.map((item) => (
                <li key={item.id} className="rounded-md border border-slate-800 p-3 text-sm">
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-slate-400">{item.state}{item.proof ? ` · ${item.proof}` : ""}</p>
                  <button className="nb-button mt-2" type="button" onClick={() => dispatch({ type: "toggle-deliverable", deliverableId: item.id })}>
                    Toggle completion
                  </button>
                </li>
              ))}
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const first = scenario.deliverables[0];
                  if (!first) return;
                  dispatch({ type: "add-proof", deliverableId: first.id, proof: proofDraft });
                  setProofDraft("");
                }}
              >
                <label className="block text-sm" htmlFor="proof-note">Proof for the first deliverable</label>
                <input id="proof-note" className="nb-input w-full" value={proofDraft} onChange={(event) => setProofDraft(event.target.value)} />
                <button className="nb-button" type="submit">Save proof</button>
              </form>
            </ul>
          ) : null}

          {tab === "payments" ? (
            <div className="space-y-3 text-sm">
              <p>These rows are examples for recordkeeping. NIL Base is not sending money and is not calculating tax.</p>
              <ul className="space-y-2">
                {scenario.payments.map((payment) => (
                  <li key={payment.id} className="rounded-md border border-slate-800 p-2">
                    {payment.label}: ${payment.amount.toFixed(2)} ({payment.kind}). {payment.taxNote}
                  </li>
                ))}
              </ul>
              <button
                className="nb-button"
                type="button"
                onClick={() =>
                  dispatch({
                    type: "record-payment",
                    payment: {
                      label: "Fictional product received",
                      amount: scenario.terms.noncashValue ?? 0,
                      kind: "product",
                      taxNote: "Keep the item and the date. The IRS page says noncash NIL value can be income. This is not a tax return.",
                    },
                  })
                }
              >
                Record mock product receipt
              </button>
            </div>
          ) : null}

          {tab === "history" ? (
            <ol className="space-y-2 text-sm" data-testid="demo-history">
              {scenario.events.map((event) => (
                <li key={event.id} className="rounded-md border border-slate-800 p-2">
                  <p className="font-medium">{event.label}</p>
                  <p className="text-xs text-slate-400">{event.actor} · {event.at}</p>
                  <p>{event.detail}</p>
                </li>
              ))}
            </ol>
          ) : null}
        </article>

        <aside className="space-y-4">
          <section className="nb-panel space-y-2">
            <p className="nb-kicker">Completeness</p>
            <p className="text-3xl font-semibold" data-testid="completeness-score">{analysis.completenessPercent}%</p>
            <p className="text-sm text-slate-300">
              Total value: {analysis.valueComplete && analysis.totalValue !== null ? `$${analysis.totalValue.toFixed(2)}` : "Incomplete — a blank amount is not zero"}
            </p>
            <ul className="space-y-1 text-sm">
              {analysis.missing.map((item) => (
                <li key={item.id}>Missing: {item.label}</li>
              ))}
            </ul>
          </section>
          <section className="nb-panel space-y-2" data-testid="risk-list">
            <p className="nb-kicker">Risk and source</p>
            <ul className="space-y-2">
              {analysis.findings.map((item) => (
                <li key={item.id} className="rounded-md border border-slate-800 p-2 text-sm">
                  <p className="font-medium">{item.severity}: {item.title}</p>
                  <p className="text-slate-300">{item.detail}</p>
                  <p className="text-xs text-slate-400">Field: {item.supportingField}. {item.classification.replaceAll("_", " ")}. Reviewed {item.source.lastReviewed}.</p>
                  <a className="text-xs text-sky-300 underline" href={item.source.url}>
                    {item.source.organization}: {item.source.title}
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <section className="nb-panel space-y-2 text-sm">
            <p className="nb-kicker">Reporting</p>
            <p>{analysis.reporting.headline}</p>
            <p data-testid="reporting-deadline">{analysis.reporting.deadline ? `Weekday estimate ${analysis.reporting.deadline}` : "No dated deadline"}</p>
            <p className="text-slate-300">{analysis.reporting.deadlineNote}</p>
          </section>
          <section className="nb-panel space-y-2 text-sm">
            <p className="nb-kicker">Your pathway</p>
            <ul className="list-disc space-y-1 pl-4">
              {analysis.rightsSummary.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="text-xs text-slate-400">{analysis.disclaimer}</p>
          </section>
          {scenario.role === "compliance" ? (
            <form
              className="nb-panel space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                dispatch({
                  type: "set-official",
                  officialOutcome: "OFFICIALLY_CLEARED_VERIFIED",
                  officialReference,
                  officialEvidenceNote: officialNote,
                  officialAttestation,
                });
              }}
            >
              <p className="nb-kicker">Official outcome</p>
              <p className="text-xs text-slate-400">Leaving this blank cannot produce a cleared status. NIL Base still does not contact NIL Go.</p>
              <label className="block text-sm" htmlFor="official-ref">External reference</label>
              <input id="official-ref" className="nb-input w-full" value={officialReference} onChange={(event) => setOfficialReference(event.target.value)} />
              <label className="block text-sm" htmlFor="official-note">Evidence you reviewed</label>
              <textarea id="official-note" className="nb-input min-h-20 w-full" value={officialNote} onChange={(event) => setOfficialNote(event.target.value)} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={officialAttestation} onChange={(event) => setOfficialAttestation(event.target.checked)} />
                I reviewed the official evidence in this simulation
              </label>
              <button className="nb-button" type="submit">Record simulated official outcome</button>
            </form>
          ) : null}
          <button className="nb-button w-full" type="button" onClick={() => dispatch({ type: "reset", scenarioId: scenario.id })}>
            Reset demo
          </button>
        </aside>
      </section>
    </main>
  );
}

function scenarioTitle(id: DemoScenarioId): string {
  if (id === "ca-high-school") return "Scenario A · California high school";
  if (id === "ncaa-di") return "Scenario B · NCAA Division I";
  return "Scenario C · Brand and compliance review";
}

function choiceClass(active: boolean): string {
  return `min-h-11 rounded-md border px-3 py-2 text-left text-sm ${active ? "border-sky-500 bg-slate-900 text-white" : "border-slate-700 text-slate-200"}`;
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Field({ label, value, onChange, wide = false }: { label: string; value: string; onChange: (value: string) => void; wide?: boolean }) {
  const id = `demo-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <label className={`block text-sm ${wide ? "sm:col-span-2" : ""}`} htmlFor={id}>
      {label}
      <input id={id} className="nb-input mt-1 w-full" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function MoneyField({ label, value, onChange }: { label: string; value: number | null; onChange: (value: number | null) => void }) {
  const id = `demo-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <label className="block text-sm" htmlFor={id}>
      {label}
      <input
        id={id}
        inputMode="decimal"
        className="nb-input mt-1 w-full"
        value={value === null ? "" : String(value)}
        onChange={(event) => {
          const next = event.target.value.trim();
          if (!next) {
            onChange(null);
            return;
          }
          const parsed = Number(next);
          onChange(Number.isFinite(parsed) ? parsed : null);
        }}
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  const id = `demo-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <label className="block text-sm" htmlFor={id}>
      {label}
      <select id={id} className="nb-input mt-1 w-full" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

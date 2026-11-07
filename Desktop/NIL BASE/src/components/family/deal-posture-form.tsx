"use client";

import { useState } from "react";
import { savePostureAction, recordOfficialOutcomeAction, setActivityPhaseAction } from "@/modules/family-pathway/actions";

export function DealPostureForm({
  orgId,
  dealId,
  canEdit,
  canRecordOutcome,
}: {
  orgId: string;
  dealId: string;
  canEdit: boolean;
  canRecordOutcome: boolean;
}) {
  const [message, setMessage] = useState("");

  return (
    <div className="space-y-6">
      {canEdit ? (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const result = await savePostureAction(orgId, dealId, {
              cashAmount: numberOrNull(form.get("cashAmount")),
              noncashValue: numberOrNull(form.get("noncashValue")),
              contingentValue: numberOrNull(form.get("contingentValue")),
              paymentTiming: String(form.get("paymentTiming") ?? ""),
              deliverableSummary: String(form.get("deliverableSummary") ?? ""),
              businessPurpose: String(form.get("businessPurpose") ?? ""),
              schoolAffiliation: String(form.get("schoolAffiliation") ?? "unknown"),
              associatedEntity: String(form.get("associatedEntity") ?? "unknown"),
              disclosurePlan: String(form.get("disclosurePlan") ?? ""),
              productOrService: String(form.get("productOrService") ?? ""),
              mediaUsage: String(form.get("mediaUsage") ?? ""),
              terminationTerms: String(form.get("terminationTerms") ?? ""),
              imageRightsAfter: String(form.get("imageRightsAfter") ?? ""),
              termLength: String(form.get("termLength") ?? ""),
              writtenTermsOnFile: form.get("writtenTermsOnFile") === "on",
              agreementDate: String(form.get("agreementDate") ?? "") || null,
            });
            setMessage(result.error ?? "Terms saved. The check above uses the saved fields.");
          }}
        >
          <Money name="cashAmount" label="Cash" />
          <Money name="noncashValue" label="Noncash value" />
          <Money name="contingentValue" label="Contingent value" />
          <Text name="paymentTiming" label="Payment timing" />
          <Text name="termLength" label="Term length" />
          <Text name="agreementDate" label="Agreement date (YYYY-MM-DD)" />
          <Text name="productOrService" label="Product or service" wide />
          <Text name="deliverableSummary" label="Deliverables" wide />
          <Text name="businessPurpose" label="Business purpose" wide />
          <Text name="mediaUsage" label="Media usage" wide />
          <Text name="terminationTerms" label="Termination" />
          <Text name="imageRightsAfter" label="Image rights after the term" />
          <Text name="disclosurePlan" label="Disclosure plan" wide />
          <Select name="schoolAffiliation" label="School affiliation" options={["unknown", "none", "uses_marks", "nonprofit_appearance"]} />
          <Select name="associatedEntity" label="Associated entity" options={["unknown", "no", "yes"]} />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input name="writtenTermsOnFile" type="checkbox" /> Written terms are in the file
          </label>
          <button className="nb-button sm:col-span-2" type="submit">Save deal check</button>
        </form>
      ) : <p className="text-sm text-slate-400">You can read this check. Editing terms requires an advisor.</p>}

      {canRecordOutcome ? (
        <form
          className="space-y-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const result = await recordOfficialOutcomeAction(orgId, dealId, {
              outcome: String(form.get("outcome")) as "NOT_RECORDED",
              submissionReference: String(form.get("submissionReference") ?? ""),
              evidenceNote: String(form.get("evidenceNote") ?? ""),
              verifierAttestation: form.get("verifierAttestation") === "on",
            });
            setMessage(result.error ?? "Official outcome recorded separately from the internal workflow.");
          }}
        >
          <p className="text-sm font-medium">Official outcome</p>
          <select name="outcome" className="nb-input w-full">
            <option value="NOT_RECORDED">Official outcome not recorded</option>
            <option value="REPORTED_EXTERNALLY">Reported externally</option>
            <option value="EXTERNAL_REVISION_REQUESTED">External revision requested</option>
            <option value="OFFICIALLY_CLEARED_VERIFIED">Officially cleared, verified</option>
            <option value="NOT_CLEARED">Not cleared</option>
          </select>
          <input name="submissionReference" className="nb-input w-full" placeholder="External reference" />
          <textarea name="evidenceNote" className="nb-input min-h-20 w-full" placeholder="What official evidence did you review?" />
          <label className="flex items-center gap-2 text-sm">
            <input name="verifierAttestation" type="checkbox" /> I reviewed that evidence
          </label>
          <button className="nb-button" type="submit">Record official outcome</button>
        </form>
      ) : null}

      {canEdit ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const phase = String(form.get("phase")) as "INTAKE" | "FULFILLMENT" | "CLOSED";
            const result = await setActivityPhaseAction(orgId, dealId, phase);
            setMessage(result.error ?? "Activity phase saved. The internal deal status was not changed.");
          }}
        >
          <select name="phase" className="nb-input">
            <option value="INTAKE">Intake</option>
            <option value="FULFILLMENT">Fulfillment</option>
            <option value="CLOSED">Closed activity</option>
          </select>
          <button className="nb-button" type="submit">Save activity phase</button>
        </form>
      ) : null}
      {message ? <p className="text-sm text-slate-200">{message}</p> : null}
    </div>
  );
}

function numberOrNull(value: FormDataEntryValue | null): number | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function Text({ name, label, wide = false }: { name: string; label: string; wide?: boolean }) {
  return (
    <label className={`block text-sm ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      <input name={name} className="nb-input mt-1 w-full" />
    </label>
  );
}

function Money({ name, label }: { name: string; label: string }) {
  return (
    <label className="block text-sm">
      {label}
      <input name={name} inputMode="decimal" className="nb-input mt-1 w-full" />
    </label>
  );
}

function Select({ name, label, options }: { name: string; label: string; options: string[] }) {
  return (
    <label className="block text-sm">
      {label}
      <select name={name} className="nb-input mt-1 w-full">
        {options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

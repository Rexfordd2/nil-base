"use client";

import { useState } from "react";
import { saveOwnPathwayAction } from "@/modules/family-pathway/actions";
import type { StoredPathway } from "@/modules/family-pathway/map";

export function PathwayForm({ orgId, initial }: { orgId: string; initial: StoredPathway | null }) {
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(initial);

  return (
    <form
      className="space-y-3 rounded-lg border bg-white p-4 text-sm text-gray-900"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const input: StoredPathway = {
          ageBand: String(form.get("ageBand")) as StoredPathway["ageBand"],
          jurisdiction: String(form.get("jurisdiction") ?? ""),
          pathway: String(form.get("pathway")) as StoredPathway["pathway"],
          governingBody: String(form.get("governingBody") ?? ""),
          division: String(form.get("division") ?? ""),
          schoolName: String(form.get("schoolName") ?? ""),
          desiredActivity: String(form.get("desiredActivity") ?? ""),
          hasProposedDeal: form.get("hasProposedDeal") === "on",
          parentInvolved: form.get("parentInvolved") === "on",
          advisorInvolved: form.get("advisorInvolved") === "on",
          complianceReviewerInvolved: form.get("complianceReviewerInvolved") === "on",
        };
        const result = await saveOwnPathwayAction(orgId, input);
        if (result.error) {
          setMessage(result.error);
          return;
        }
        setSaved(input);
        setMessage("Saved. The explanation below uses these answers.");
      }}
    >
      <Select name="ageBand" label="Age" {...(saved?.ageBand ? { value: saved.ageBand } : {})} options={[["UNKNOWN", "I am not sure"], ["UNDER_18", "Under 18"], ["EIGHTEEN_OR_OLDER", "18 or older"]]} />
      <Field name="jurisdiction" label="State or country" defaultValue={saved?.jurisdiction ?? ""} />
      <Select name="pathway" label="Where you play" {...(saved?.pathway ? { value: saved.pathway } : {})} options={[["HIGH_SCHOOL", "High school"], ["COLLEGE", "College"], ["TRANSFER", "Transfer"], ["OTHER", "Another path"]]} />
      <Field name="governingBody" label="Association, if you know it" defaultValue={saved?.governingBody ?? ""} />
      <Field name="division" label="Division, if you know it" defaultValue={saved?.division ?? ""} />
      <Field name="schoolName" label="School or program" defaultValue={saved?.schoolName ?? ""} />
      <Field name="desiredActivity" label="What NIL activity are you considering?" defaultValue={saved?.desiredActivity ?? ""} />
      <Check name="hasProposedDeal" label="Someone already offered a deal" {...(saved ? { defaultChecked: saved.hasProposedDeal } : {})} />
      <Check name="parentInvolved" label="A parent or guardian is involved" {...(saved ? { defaultChecked: saved.parentInvolved } : {})} />
      <Check name="advisorInvolved" label="An advisor or representative is involved" {...(saved ? { defaultChecked: saved.advisorInvolved } : {})} />
      <Check name="complianceReviewerInvolved" label="A school compliance reviewer is involved" {...(saved ? { defaultChecked: saved.complianceReviewerInvolved } : {})} />
      <button className="rounded-md bg-gray-900 px-3 py-2 text-white" type="submit">Save my pathway</button>
      {message ? <p>{message}</p> : null}
    </form>
  );
}

function Field({ name, label, defaultValue }: { name: string; label: string; defaultValue: string }) {
  return (
    <label className="block">
      {label}
      <input name={name} defaultValue={defaultValue} className="mt-1 w-full rounded-md border px-2 py-2" />
    </label>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value?: string; options: Array<[string, string]> }) {
  return (
    <label className="block">
      {label}
      <select name={name} defaultValue={value ?? options[0]?.[0]} className="mt-1 w-full rounded-md border px-2 py-2">
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>{optionLabel}</option>
        ))}
      </select>
    </label>
  );
}

function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2">
      <input name={name} type="checkbox" defaultChecked={defaultChecked} /> {label}
    </label>
  );
}

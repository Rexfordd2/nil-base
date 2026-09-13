"use client";
import { useState } from "react";
import { Field, inputClass } from "./ui";
import { KIND_LABELS, OPPORTUNITY_KINDS, isNilKind } from "@/modules/alumni-network/catalog";

type InitialOffer = {
  kind: string;
  audience: string;
  title: string;
  description: string;
  location: string | null;
  externalUrl: string | null;
  compensationCents: number | null;
  compensationBasis: string | null;
  businessPurpose: string | null;
  deliverables: string | null;
};
export function OpportunityFields({ initial }: { initial?: InitialOffer }) {
  const [kind, setKind] = useState(initial?.kind ?? "JOB");
  const nil = isNilKind(kind);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type of support">
          <select
            className={inputClass}
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {OPPORTUNITY_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Who can benefit?">
          <select
            key={kind}
            className={inputClass}
            name="audience"
            defaultValue={
              kind === initial?.kind
                ? initial.audience
                : kind === "PROGRAM_GIFT"
                  ? "PROGRAM"
                  : "ADULT_ALUMNI"
            }
          >
            {kind === "PROGRAM_GIFT" ? (
              <option value="PROGRAM">The program / institution</option>
            ) : (
              <>
                <option value="ADULT_ALUMNI">Adult alumni</option>
                <option value="COLLEGE_ATHLETES">College athletes</option>
                {!nil && !["JOB", "INTERNSHIP", "MENTORSHIP"].includes(kind) ? (
                  <option value="PROGRAM">The program / institution</option>
                ) : null}
                <option value="MINORS_OR_PROSPECTS">Minors or prospects — review only</option>
              </>
            )}
          </select>
        </Field>
      </div>
      <Field label="Opportunity title">
        <input
          name="title"
          defaultValue={initial?.title ?? ""}
          required
          maxLength={180}
          className={inputClass}
          placeholder={
            kind === "JOB"
              ? "Marketing coordinator at an alumni-owned business"
              : "Describe the opportunity"
          }
        />
      </Field>
      <Field
        label="Details"
        hint={
          kind === "JOB" || kind === "INTERNSHIP"
            ? "Describe the work, supervisor, hours, required skills and application process."
            : "Describe the offer, intended recipient, timing and any conditions."
        }
      >
        <textarea
          name="description"
          defaultValue={initial?.description ?? ""}
          required
          maxLength={5000}
          rows={5}
          className={inputClass}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Location / remote availability">
          <input
            name="location"
            defaultValue={initial?.location ?? ""}
            maxLength={160}
            className={inputClass}
          />
        </Field>
        <Field
          label="Application or information link"
          hint="Public HTTPS link. Program giving uses the program's separately verified destination."
        >
          <input
            name="externalUrl"
            defaultValue={initial?.externalUrl ?? ""}
            type="url"
            className={inputClass}
            maxLength={2000}
          />
        </Field>
      </div>
      <details className="rounded-lg border border-slate-600 p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          Proposed amount (optional)
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Amount in USD">
            <input
              name="amount"
              defaultValue={
                initial?.compensationCents != null
                  ? (initial.compensationCents / 100).toFixed(2)
                  : ""
              }
              inputMode="decimal"
              placeholder="250.00"
              className={inputClass}
            />
          </Field>
          <Field label="Amount basis">
            <select
              name="compensationBasis"
              className={inputClass}
              defaultValue={initial?.compensationBasis ?? ""}
            >
              <option value="">Not specified</option>
              <option value="TOTAL">Total proposed amount</option>
              {!nil ? <option value="HOURLY">Per hour</option> : null}
              <option value="IN_KIND_ESTIMATE">Estimated non-cash value</option>
            </select>
          </Field>
        </div>
      </details>
      {nil ? (
        <div className="space-y-4 rounded-lg border border-teal-500/30 p-4">
          <Field
            label="Commercial purpose"
            hint="What product or service will the paying business promote?"
          >
            <textarea
              name="businessPurpose"
              defaultValue={initial?.businessPurpose ?? ""}
              required
              maxLength={2000}
              rows={3}
              className={inputClass}
            />
          </Field>
          <Field
            label="Promised work and rights"
            hint="Deliverables, dates, channels, usage term and exclusivity where known."
          >
            <textarea
              name="deliverables"
              defaultValue={initial?.deliverables ?? ""}
              required
              maxLength={2000}
              rows={3}
              className={inputClass}
            />
          </Field>
        </div>
      ) : null}
    </>
  );
}

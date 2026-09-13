import type { AlumniSupporter } from "@prisma/client";
import { SUPPORTER_KINDS } from "@/modules/alumni-network/catalog";
import { Field, inputClass } from "./ui";

type Contact = Pick<
  AlumniSupporter,
  | "name"
  | "email"
  | "kind"
  | "company"
  | "expertise"
  | "relationshipNotes"
  | "consentNote"
  | "adultAttestedAt"
> & { preferences: { programId: string }[] };
export function SupporterFields({
  programs,
  initial,
}: {
  programs: { id: string; name: string }[];
  initial?: Contact;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact's full name">
          <input
            name="name"
            required
            maxLength={160}
            defaultValue={initial?.name ?? ""}
            className={inputClass}
          />
        </Field>
        <Field label="Email">
          <input
            name="email"
            type="email"
            required
            maxLength={254}
            defaultValue={initial?.email ?? ""}
            className={inputClass}
          />
        </Field>
        <Field label="Contact type">
          <select name="kind" defaultValue={initial?.kind ?? "ALUM"} className={inputClass}>
            {SUPPORTER_KINDS.map((k) => (
              <option key={k} value={k}>
                {k.toLowerCase()}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Business or employer (optional)">
          <input
            name="company"
            maxLength={160}
            defaultValue={initial?.company ?? ""}
            className={inputClass}
          />
        </Field>
      </div>
      <Field label="Expertise, career interests or resources">
        <textarea
          name="expertise"
          rows={3}
          maxLength={1000}
          defaultValue={initial?.expertise ?? ""}
          className={inputClass}
        />
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Preferred programs (choose 1–20)</legend>
        <div className="flex flex-wrap gap-4">
          {programs.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="preferredProgramIds"
                value={p.id}
                defaultChecked={
                  initial?.preferences.some((preference) => preference.programId === p.id) ?? false
                }
              />
              {p.name}
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        label="Relationship to the school or program"
        hint="Record known alumni, donor, business and institutional relationships. Mark uncertainty."
      >
        <textarea
          name="relationshipNotes"
          required
          maxLength={1500}
          rows={3}
          defaultValue={initial?.relationshipNotes ?? ""}
          className={inputClass}
        />
      </Field>
      <Field
        label="Permission to keep this contact"
        hint="Record who gave permission, its scope and date. Use the adult representative for a business. Keep sensitive personal details out of this note."
      >
        <textarea
          name="consentNote"
          required
          maxLength={1500}
          rows={3}
          defaultValue={initial?.consentNote ?? ""}
          className={inputClass}
        />
      </Field>
      <label className="flex items-start gap-3 rounded-lg border border-slate-600 p-4 text-sm text-slate-200">
        <input
          name="adultConfirmed"
          type="checkbox"
          required
          defaultChecked={initial?.adultAttestedAt != null}
          className="mt-1"
        />
        <span>
          I have recorded that this contact is 18 or older and permitted these details to be held
          for the stated purpose. Sharing information or making an introduction requires separate
          permission.
        </span>
      </label>
    </>
  );
}

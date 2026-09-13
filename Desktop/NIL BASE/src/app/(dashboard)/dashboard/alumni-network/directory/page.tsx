import Link from "next/link";
import { SupporterFields } from "@/components/alumni-network/supporter-fields";
import { requireActiveOrganization } from "@/modules/orgs";
import { getDirectory } from "@/modules/alumni-network/service";
import { canUseNetwork } from "@/modules/alumni-network/access";
import { PROGRAM_LEVELS } from "@/modules/alumni-network/catalog";
import {
  createProgramAction,
  createSupporterAction,
  verifyGivingAction,
  archiveSupporterAction,
} from "@/modules/alumni-network/actions";
import { NetworkForm } from "@/components/alumni-network/network-form";
import { Field, Panel, inputClass } from "@/components/alumni-network/ui";

export default async function DirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgId, role } = await requireActiveOrganization();
  const { programs, supporters } = await getDirectory(orgId);
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 120).toLowerCase() : "";
  const selected = typeof params.program === "string" ? params.program : "";
  const shown = supporters.filter(
    (s) =>
      (!q ||
        [s.name, s.company, s.expertise].filter(Boolean).join(" ").toLowerCase().includes(q)) &&
      (!selected || s.preferences.some((p) => p.programId === selected)),
  );
  const manage = canUseNetwork(role, "manage");
  const review = canUseNetwork(role, "review");
  return (
    <div className="space-y-6">
      <Panel title="Programs you support">
        {programs.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {programs.map((p) => (
              <article key={p.id} className="rounded-lg border border-slate-600 p-4">
                <h3 className="text-lg font-semibold">{p.name}</h3>
                <p className="mt-1 text-sm text-slate-300">
                  {p.institution} · {p.sport} · {p.level.replaceAll("_", " ")} · {p.jurisdiction}
                </p>
                <p className="mt-3 text-sm text-slate-300">
                  {p.givingVerifiedAt
                    ? "Giving destination verified by a reviewer on " +
                      p.givingVerifiedAt.toISOString().slice(0, 10)
                    : "Giving destination needs verification."}
                </p>
                {review ? (
                  <details className="mt-4">
                    <summary className="cursor-pointer text-sm text-teal-200">
                      Verify giving destination
                    </summary>
                    <div className="mt-3">
                      <NetworkForm action={verifyGivingAction} label="Record verification">
                        <input type="hidden" name="id" value={p.id} />
                        <Field label="Official giving address">
                          <input
                            name="givingUrl"
                            type="url"
                            required
                            defaultValue={p.givingUrl ?? ""}
                            maxLength={2000}
                            className={inputClass}
                          />
                        </Field>
                        <Field label="Receiving institution or fund">
                          <input
                            name="recipientName"
                            required
                            defaultValue={p.recipientName ?? ""}
                            maxLength={160}
                            className={inputClass}
                          />
                        </Field>
                        <Field
                          label="Verification evidence"
                          hint="Record the official source, contact or confirmation and date. Avoid links containing access tokens."
                        >
                          <textarea
                            name="evidence"
                            required
                            maxLength={1500}
                            rows={3}
                            className={inputClass}
                          />
                        </Field>
                        <label className="flex gap-3 text-sm">
                          <input type="checkbox" name="confirmed" required />I checked the
                          destination and receiving organization.
                        </label>
                      </NetworkForm>
                    </div>
                  </details>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <p className="text-slate-300">
            Add the first school and sport your network wants to support.
          </p>
        )}
        {manage ? (
          <details className="mt-5 border-t border-slate-700 pt-4">
            <summary className="cursor-pointer font-semibold text-teal-200">Add a program</summary>
            <div className="mt-4">
              <NetworkForm action={createProgramAction} label="Save program">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Program name">
                    <input
                      name="name"
                      required
                      maxLength={160}
                      className={inputClass}
                      placeholder="Football alumni network"
                    />
                  </Field>
                  <Field label="School or institution">
                    <input name="institution" required maxLength={160} className={inputClass} />
                  </Field>
                  <Field label="Sport">
                    <input name="sport" required maxLength={80} className={inputClass} />
                  </Field>
                  <Field label="State or jurisdiction">
                    <input
                      name="jurisdiction"
                      required
                      maxLength={80}
                      className={inputClass}
                      placeholder="California"
                    />
                  </Field>
                  <Field label="Governing context">
                    <select name="level" className={inputClass}>
                      {PROGRAM_LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {l.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </NetworkForm>
            </div>
          </details>
        ) : null}
      </Panel>
      <Panel title="Supporters & alumni">
        <form className="mb-5 grid gap-3 sm:grid-cols-3">
          <Field label="Find people, businesses or expertise">
            <input name="q" defaultValue={q} maxLength={120} className={inputClass} />
          </Field>
          <Field label="Program preference">
            <select name="program" defaultValue={selected} className={inputClass}>
              <option value="">All programs</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <button
            type="submit"
            className="self-end rounded-lg border border-teal-400 px-4 py-2.5 text-sm text-teal-100"
          >
            Find supporters
          </button>
        </form>
        <p className="mb-4 text-sm text-slate-400">
          Private to authorized staff. Program preferences and contact types are recorded
          statements, not verified school affiliations.
        </p>
        {shown.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {shown.map((s) => (
              <article key={s.id} className="space-y-2 rounded-lg border border-slate-600 p-4">
                <h3 className="text-lg font-semibold">{s.name}</h3>
                <p className="text-sm text-slate-300">
                  {s.kind.toLowerCase()} {s.company ? "· " + s.company : ""}
                </p>
                <p className="break-all text-sm">{s.email}</p>
                {manage ? (
                  <Link
                    href={"/dashboard/alumni-network/directory/" + s.id + "/edit"}
                    className="inline-block text-sm text-teal-200 underline"
                  >
                    Edit profile & preferences
                  </Link>
                ) : null}
                {!s.adultAttestedAt ? (
                  <p className="text-sm text-amber-200">
                    Adult-consent attestation needed before coordination.
                  </p>
                ) : null}
                {s.expertise ? <p className="text-sm text-slate-300">{s.expertise}</p> : null}
                <p className="text-sm text-teal-200">
                  {s.preferences.map((p) => p.program.name).join(" · ")}
                </p>
                <details>
                  <summary className="cursor-pointer text-sm text-slate-300">
                    Relationship and permission notes
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{s.relationshipNotes}</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{s.consentNote}</p>
                </details>
                {manage ? (
                  <details>
                    <summary className="cursor-pointer text-sm text-slate-400">
                      Archive contact
                    </summary>
                    <div className="mt-3">
                      <NetworkForm action={archiveSupporterAction} label="Archive supporter">
                        <input type="hidden" name="id" value={s.id} />
                        <Field label="Reason">
                          <input
                            name="note"
                            required
                            minLength={5}
                            maxLength={1500}
                            className={inputClass}
                          />
                        </Field>
                      </NetworkForm>
                    </div>
                  </details>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <p className="text-slate-300">
            No supporters match. Add a consenting adult contact or change your filters.
          </p>
        )}
        {supporters.length >= 500 ? (
          <p className="mt-3 text-sm text-amber-200">
            This pilot displays the first 500 contacts. Ask the operator to narrow the organization
            scope before adding more.
          </p>
        ) : null}
        {manage && programs.length ? (
          <details className="mt-5 border-t border-slate-700 pt-4">
            <summary className="cursor-pointer font-semibold text-teal-200">
              Add a consenting adult contact
            </summary>
            <div className="mt-4">
              <NetworkForm action={createSupporterAction} label="Save supporter">
                <SupporterFields programs={programs} />
              </NetworkForm>
            </div>
          </details>
        ) : null}
      </Panel>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/modules/orgs";
import { listAthletesForOrganization } from "@/modules/athletes";
import { NotFoundError } from "@/lib/errors";
import { getOpportunity, getDirectory } from "@/modules/alumni-network/service";
import { canUseNetwork } from "@/modules/alumni-network/access";
import {
  ACTIVITY_KINDS,
  KIND_LABELS,
  STATUS_LABELS,
  checklistFor,
  isNilKind,
  nextStatuses,
  type OpportunityKind,
} from "@/modules/alumni-network/catalog";
import {
  handoffToDealAction,
  recordActivityAction,
  reviseOpportunityAction,
  transitionOpportunityAction,
} from "@/modules/alumni-network/actions";
import { OpportunityFields } from "@/components/alumni-network/opportunity-fields";
import { NetworkForm } from "@/components/alumni-network/network-form";
import { Field, Panel, Status, formatMoney, inputClass } from "@/components/alumni-network/ui";

export default async function OpportunityPage({
  params,
}: {
  params: Promise<{ opportunityId: string }>;
}) {
  const { orgId, role } = await requireActiveOrganization();
  const { opportunityId } = await params;
  const result = await getOpportunity(orgId, opportunityId).catch((e: unknown) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const { opportunity: o, activities } = result;
  const manage = canUseNetwork(role, "manage");
  const directory = manage ? await getDirectory(orgId) : { supporters: [], programs: [] };
  const review = canUseNetwork(role, "review");
  const canHandoff =
    manage && isNilKind(o.kind) && o.status === "READY" && !o.supporter.archivedAt && !o.deal;
  const athletes = canHandoff ? await listAthletesForOrganization(orgId) : [];
  const statuses = nextStatuses(o.status).filter((s) =>
    s === "READY" || s === "NEEDS_INFO" ? review : manage,
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-teal-200">
            {KIND_LABELS[o.kind as OpportunityKind] ?? o.kind} · {o.program.institution} ·{" "}
            {o.program.sport}
          </p>
          <h2 className="mt-2 text-2xl font-semibold">{o.title}</h2>
          <p className="mt-2 text-sm text-slate-300">
            Offered by {o.supporter.company ?? o.supporter.name} ·{" "}
            {o.location ?? "Location not specified"}
          </p>
        </div>
        <Status value={o.status} />
      </div>
      {o.supporter.archivedAt ? (
        <p className="rounded-lg border border-amber-400/50 p-4 text-amber-100">
          This supporter is archived. New coordination and deal handoff are unavailable.
        </p>
      ) : null}
      <div className="grid items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Panel title="The offer">
            <p className="whitespace-pre-wrap text-slate-200">{o.description}</p>
            <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-400">Intended audience</dt>
                <dd>{o.audience.replaceAll("_", " ").toLowerCase()}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Proposed amount</dt>
                <dd>
                  {formatMoney(o.compensationCents)}
                  {o.compensationBasis === "HOURLY"
                    ? " / hour"
                    : o.compensationBasis === "IN_KIND_ESTIMATE"
                      ? " estimated non-cash value"
                      : ""}
                </dd>
              </div>
            </dl>
            {o.businessPurpose ? (
              <div className="mt-5">
                <h3 className="font-semibold">Commercial purpose</h3>
                <p className="mt-2 whitespace-pre-wrap text-slate-300">{o.businessPurpose}</p>
              </div>
            ) : null}
            {o.deliverables ? (
              <div className="mt-5">
                <h3 className="font-semibold">Promised work and rights</h3>
                <p className="mt-2 whitespace-pre-wrap text-slate-300">{o.deliverables}</p>
              </div>
            ) : null}
            {o.externalUrl &&
            o.kind !== "PROGRAM_GIFT" &&
            o.status === "READY" &&
            !o.supporter.archivedAt ? (
              <a
                href={o.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-block text-teal-200 underline"
              >
                Open application or information site (external)
              </a>
            ) : null}
          </Panel>
          {manage && ["DRAFT", "NEEDS_INFO"].includes(o.status) && !o.dealId ? (
            <Panel title="Revise the offer">
              <details>
                <summary className="cursor-pointer text-teal-200">
                  Edit details before resubmitting
                </summary>
                <div className="mt-4">
                  <NetworkForm
                    key={o.version}
                    action={reviseOpportunityAction}
                    label="Save revision"
                  >
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="version" value={o.version} />
                    <Field label="Program">
                      <select name="programId" defaultValue={o.programId} className={inputClass}>
                        {directory.programs.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} · {p.sport}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Supporter">
                      <select
                        name="supporterId"
                        defaultValue={o.supporterId}
                        className={inputClass}
                      >
                        {directory.supporters.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <OpportunityFields initial={o} />
                  </NetworkForm>
                </div>
              </details>
            </Panel>
          ) : null}
          <Panel title="Activity and outcomes">
            {activities.length ? (
              <ol className="space-y-4">
                {activities.map((a) => (
                  <li key={a.id} className="border-l-2 border-teal-500/50 pl-4">
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <strong>{a.kind.replaceAll("_", " ").toLowerCase()}</strong>
                      <time className="text-slate-400" dateTime={a.createdAt.toISOString()}>
                        {a.createdAt.toISOString().slice(0, 10)}
                      </time>
                    </div>
                    {a.participant ? (
                      <p className="mt-1 text-sm text-teal-200">
                        Participant: {a.participant.name}
                      </p>
                    ) : null}
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{a.note}</p>
                    {a.amountCents !== null ? (
                      <p className="mt-1 text-sm">
                        {formatMoney(a.amountCents)} · recorded by staff
                      </p>
                    ) : null}
                    {a.evidenceUrl ? (
                      <a
                        href={a.evidenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-block text-sm text-teal-200 underline"
                      >
                        Open supporting record (external)
                      </a>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-slate-300">
                No activity recorded. Review the offer, then record introductions and outcomes as
                they happen.
              </p>
            )}
            {activities.length === 200 ? (
              <p className="mt-3 text-sm text-slate-400">Showing the latest 200 entries.</p>
            ) : null}
            {manage ? (
              <details className="mt-5 border-t border-slate-700 pt-4">
                <summary className="cursor-pointer font-semibold text-teal-200">
                  Record an update
                </summary>
                <div className="mt-4">
                  <NetworkForm action={recordActivityAction} label="Record activity">
                    <input type="hidden" name="id" value={o.id} />
                    <Field label="Update type">
                      <select name="kind" className={inputClass}>
                        {ACTIVITY_KINDS.filter((k) =>
                          k === "PLEDGE"
                            ? o.kind === "PROGRAM_GIFT"
                            : ["APPLICATION", "INTERVIEW", "PLACEMENT"].includes(k)
                              ? ["JOB", "INTERNSHIP"].includes(o.kind)
                              : k === "MENTOR_SESSION"
                                ? o.kind === "MENTORSHIP"
                                : true,
                        ).map((k) => (
                          <option key={k} value={k}>
                            {k.replaceAll("_", " ").toLowerCase()}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Participating adult contact (career / mentoring)">
                      <select name="participantId" className={inputClass}>
                        <option value="">No participant selected</option>
                        {directory.supporters.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <label className="flex gap-3 text-sm">
                      <input name="permissionConfirmed" type="checkbox" />
                      The participant permitted this activity to be recorded. Any introduction or
                      resume sharing was separately authorized.
                    </label>
                    <Field
                      label="What happened?"
                      hint="For an introduction, identify the consenting participants and the permission obtained. Do not include medical, financial-account or other sensitive details."
                    >
                      <textarea
                        name="note"
                        required
                        rows={3}
                        maxLength={2500}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Amount in USD (if relevant)">
                      <input name="amount" inputMode="decimal" className={inputClass} />
                    </Field>
                    <Field
                      label="Supporting record link"
                      hint="Required for a recorded receipt. Use a stable authorized document link without a secret access token."
                    >
                      <input
                        name="evidenceUrl"
                        type="url"
                        maxLength={2000}
                        className={inputClass}
                      />
                    </Field>
                  </NetworkForm>
                </div>
              </details>
            ) : null}
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Review and next action">
            <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300">
              {checklistFor(o.kind).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-slate-400">
              Ready to coordinate is an internal status. It does not establish school or
              governing-body clearance.
            </p>
            {o.reviewNote ? (
              <div className="mt-4 border-t border-slate-700 pt-4">
                <p className="text-sm font-semibold">Latest review note</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-300">{o.reviewNote}</p>
                {o.policyReference ? (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-400">
                    Policy or approval: {o.policyReference}
                  </p>
                ) : null}
              </div>
            ) : null}
            {statuses.length ? (
              <div className="mt-5">
                <NetworkForm
                  key={o.version}
                  action={transitionOpportunityAction}
                  label="Save review status"
                >
                  <input type="hidden" name="id" value={o.id} />
                  <input type="hidden" name="version" value={o.version} />
                  <Field label="Next status">
                    <select name="status" className={inputClass}>
                      {statuses.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Review note">
                    <textarea
                      name="note"
                      required
                      rows={3}
                      maxLength={2000}
                      className={inputClass}
                    />
                  </Field>
                  {review && o.status === "REVIEW" ? (
                    <>
                      <Field
                        label="Applicable policy or program approval"
                        hint="Include the authority, source or reference, and date. Required to mark ready."
                      >
                        <textarea
                          name="policyReference"
                          maxLength={2000}
                          rows={3}
                          className={inputClass}
                        />
                      </Field>
                      <label className="flex gap-3 text-sm">
                        <input name="checklistConfirmed" type="checkbox" />I reviewed the checklist
                        and the applicable requirements.
                      </label>
                    </>
                  ) : null}
                </NetworkForm>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-300">
                An authorized operator or reviewer owns the next action.
              </p>
            )}
          </Panel>
          {o.kind === "PROGRAM_GIFT" ? (
            <Panel title="Program giving">
              <p className="text-sm text-slate-300">
                Recipient: {o.program.recipientName ?? "Not verified"}
              </p>
              <p className="mt-2 text-sm text-slate-300">
                Give through the receiving institution or fund. Record the pledge and receipt
                separately. Tax documentation comes from the recipient.
              </p>
              {o.status === "READY" &&
              o.program.givingVerifiedAt &&
              o.program.givingUrl &&
              !o.supporter.archivedAt ? (
                <a
                  href={o.program.givingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-block rounded-lg bg-teal-300 px-4 py-2.5 text-sm font-semibold text-slate-950"
                >
                  Open verified giving site (external)
                </a>
              ) : (
                <p className="mt-4 text-sm text-amber-200">
                  Review and destination verification must be completed first.
                </p>
              )}
            </Panel>
          ) : null}
          {isNilKind(o.kind) ? (
            <Panel title="NIL Base deal handoff">
              {o.deal ? (
                <Link
                  href={"/dashboard/athletes/" + o.deal.athleteId + "/deals/" + o.deal.id}
                  className="text-teal-200 underline"
                >
                  Open linked draft and its review workflow
                </Link>
              ) : canHandoff ? (
                <NetworkForm action={handoffToDealAction} label="Create draft deal">
                  <input type="hidden" name="id" value={o.id} />
                  <Field label="Athlete">
                    <select name="athleteId" required className={inputClass}>
                      <option value="">Select an athlete</option>
                      {athletes.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.firstName} {a.lastName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <p className="text-sm text-slate-400">
                    This pilot requires a recorded date of birth confirming the athlete is 18 or
                    older.
                  </p>
                  <Field label="Permission record">
                    <textarea
                      name="permissionNote"
                      required
                      rows={3}
                      maxLength={2000}
                      className={inputClass}
                    />
                  </Field>
                  <label className="flex gap-3 text-sm">
                    <input name="permissionConfirmed" type="checkbox" required />
                    The athlete authorized this draft and this organization&apos;s access.
                  </label>
                </NetworkForm>
              ) : (
                <p className="text-sm text-slate-300">
                  Complete review before an operator creates a draft for a consenting adult athlete.
                </p>
              )}
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}

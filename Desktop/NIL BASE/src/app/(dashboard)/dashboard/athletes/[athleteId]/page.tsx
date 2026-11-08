/**
 * Athlete detail page — /dashboard/athletes/[athleteId]
 *
 * Shows all athlete data: profile, school history, advisors, guardians, notes,
 * and linked document metadata. Inline forms for adding sub-records are shown
 * to users with athlete:update permission.
 */
import Link from "next/link";
import { formatCalendarDate } from "@/lib/calendar-date";
import { notFound } from "next/navigation";
import { redirect } from "next/navigation";
import { requireActiveOrganization } from "@/modules/orgs";
import { getAthleteById } from "@/modules/athletes";
import {
  addSchoolHistoryAction,
  addAthleteAdvisorAction,
  addAthleteGuardianAction,
  addAthleteNoteAction,
  linkAthletePortalLoginAction,
} from "@/modules/athletes/actions";
import { grantGuardianAccessAction } from "@/modules/family-pathway/actions";
import { canPerform } from "@/lib/permissions";

const eligibilityLabel: Record<string, string> = {
  ACTIVE: "Active",
  TRANSFERRED: "Transferred",
  GRADUATED: "Graduated",
  EXHAUSTED: "Exhausted",
};

const transferTypeLabel: Record<string, string> = {
  PORTAL: "Transfer Portal",
  GRADUATE: "Graduate Transfer",
  MEDICAL: "Medical Transfer",
};

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function AthleteDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ athleteId: string }>;
  searchParams: Promise<{ formError?: string }>;
}) {
  const { athleteId } = await params;
  const { formError } = await searchParams;
  const orgCtx = await requireActiveOrganization();
  const athlete = await getAthleteById(orgCtx.orgId, athleteId);

  if (!athlete) {
    notFound();
  }

  const canUpdate = canPerform(orgCtx.role, "athlete:update");

  // ── Sub-record server actions ─────────────────────────────────────────────

  async function handleAddSchoolHistory(formData: FormData) {
    "use server";
    const result = await addSchoolHistoryAction(
      orgCtx.orgId,
      athleteId,
      formData,
    );
    if (result.data) {
      redirect(`/dashboard/athletes/${athleteId}`);
    }
  }

  async function handleAddAdvisor(formData: FormData) {
    "use server";
    const result = await addAthleteAdvisorAction(
      orgCtx.orgId,
      athleteId,
      formData,
    );
    if (result.data) {
      redirect(`/dashboard/athletes/${athleteId}`);
    }
  }

  async function handleAddGuardian(formData: FormData) {
    "use server";
    const result = await addAthleteGuardianAction(
      orgCtx.orgId,
      athleteId,
      formData,
    );
    if (result.data) {
      redirect(`/dashboard/athletes/${athleteId}`);
    }
    redirect(`/dashboard/athletes/${athleteId}?formError=${encodeURIComponent(result.error ?? "Could not add the guardian.")}`);
  }

  async function handleLinkPortal(formData: FormData) {
    "use server";
    const result = await linkAthletePortalLoginAction(orgCtx.orgId, athleteId, formData);
    if (result.data) redirect(`/dashboard/athletes/${athleteId}`);
    redirect(`/dashboard/athletes/${athleteId}?formError=${encodeURIComponent(result.error ?? "Could not link the athlete portal.")}`);
  }

  async function handleGrantGuardian(formData: FormData) {
    "use server";
    const guardianId = String(formData.get("guardianId") ?? "");
    const accessScope = String(formData.get("accessScope") ?? "NONE") as
      | "NONE"
      | "MINOR_GUARDIAN"
      | "ADULT_EXPLICIT";
    const result = await grantGuardianAccessAction(orgCtx.orgId, athleteId, guardianId, {
      portalAuthorized: formData.get("portalAuthorized") === "on",
      accessScope,
    });
    if (result.data) redirect(`/dashboard/athletes/${athleteId}`);
    redirect(`/dashboard/athletes/${athleteId}?formError=${encodeURIComponent(result.error ?? "Could not save guardian access.")}`);
  }

  async function handleAddNote(formData: FormData) {
    "use server";
    const result = await addAthleteNoteAction(
      orgCtx.orgId,
      athleteId,
      formData,
    );
    if (result.data) {
      redirect(`/dashboard/athletes/${athleteId}`);
    }
  }

  return (
    <div className="space-y-6">
      {formError ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{formError}</p>
      ) : null}
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/athletes"
              className="text-sm text-gray-500 hover:text-gray-900"
            >
              Athletes
            </Link>
            <span className="text-gray-400">/</span>
            <span className="text-sm text-gray-700">
              {athlete.firstName} {athlete.lastName}
            </span>
          </div>
          <h1 className="mt-2 text-xl font-semibold text-gray-900">
            {athlete.firstName} {athlete.lastName}
          </h1>
          <p className="mt-0.5 text-sm text-gray-500">
            {athlete.sport}
            {athlete.position ? ` · ${athlete.position}` : ""}
          </p>
        </div>
        {canUpdate && (
          <Link
            href={`/dashboard/athletes/${athleteId}/edit`}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Edit profile
          </Link>
        )}
      </div>

      {/* Profile card */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-gray-900">Profile</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-gray-500">
              Eligibility status
            </dt>
            <dd className="mt-0.5 text-sm text-gray-900">
              {eligibilityLabel[athlete.eligibilityStatus] ??
                athlete.eligibilityStatus}
            </dd>
          </div>
          {athlete.dateOfBirth && (
            <div>
              <dt className="text-xs font-medium text-gray-500">
                Date of birth
              </dt>
              <dd className="mt-0.5 text-sm text-gray-900">
                {formatCalendarDate(athlete.dateOfBirth)}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs font-medium text-gray-500">Record added</dt>
            <dd className="mt-0.5 text-sm text-gray-900">
              {formatDate(athlete.createdAt)}
            </dd>
          </div>
        </dl>
      </div>

      {/* School history */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-gray-900">
          School history
        </h2>
        {athlete.schoolHistories.length === 0 ? (
          <p className="text-sm text-gray-500">No school history entries.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {athlete.schoolHistories.map((s) => (
              <li key={s.id} className="py-3">
                <p className="text-sm font-medium text-gray-900">
                  {s.institution}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {formatDate(s.startDate)}
                  {s.endDate ? ` – ${formatDate(s.endDate)}` : " – Present"}
                  {s.transferType
                    ? ` · ${transferTypeLabel[s.transferType] ?? s.transferType}`
                    : ""}
                </p>
                {s.notes && (
                  <p className="mt-1 text-xs text-gray-600">{s.notes}</p>
                )}
              </li>
            ))}
          </ul>
        )}

        {canUpdate && (
          <details className="mt-4 rounded-md border border-dashed border-gray-300">
            <summary className="cursor-pointer px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900">
              + Add school history entry
            </summary>
            <form
              action={handleAddSchoolHistory}
              className="space-y-3 px-4 pb-4 pt-3"
            >
              <div>
                <label
                  htmlFor="sh-institution"
                  className="mb-1 block text-xs font-medium text-gray-700"
                >
                  Institution <span className="text-red-500">*</span>
                </label>
                <input
                  id="sh-institution"
                  name="institution"
                  type="text"
                  required
                  maxLength={200}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="sh-startDate"
                    className="mb-1 block text-xs font-medium text-gray-700"
                  >
                    Start date <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="sh-startDate"
                    name="startDate"
                    type="date"
                    required
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sh-endDate"
                    className="mb-1 block text-xs font-medium text-gray-700"
                  >
                    End date
                  </label>
                  <input
                    id="sh-endDate"
                    name="endDate"
                    type="date"
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="sh-transferType"
                  className="mb-1 block text-xs font-medium text-gray-700"
                >
                  Transfer type
                </label>
                <select
                  id="sh-transferType"
                  name="transferType"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
                >
                  <option value="">— None —</option>
                  <option value="PORTAL">Transfer Portal</option>
                  <option value="GRADUATE">Graduate Transfer</option>
                  <option value="MEDICAL">Medical Transfer</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="sh-notes"
                  className="mb-1 block text-xs font-medium text-gray-700"
                >
                  Notes
                </label>
                <textarea
                  id="sh-notes"
                  name="notes"
                  rows={2}
                  maxLength={2000}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
                />
              </div>
              <button
                type="submit"
                className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700"
              >
                Save entry
              </button>
            </form>
          </details>
        )}
      </div>

      {/* Advisors */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-gray-900">Advisors</h2>
        {athlete.advisors.length === 0 ? (
          <p className="text-sm text-gray-500">No advisors linked.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {athlete.advisors.map((a) => (
              <li key={a.id} className="py-3">
                <p className="text-sm font-medium text-gray-900">{a.name}</p>
                <p className="mt-0.5 text-xs text-gray-500">{a.relationship}</p>
                {(a.contactEmail ?? a.contactPhone) && (
                  <p className="mt-0.5 text-xs text-gray-500">
                    {a.contactEmail}
                    {a.contactEmail && a.contactPhone ? " · " : ""}
                    {a.contactPhone}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {canUpdate && (
          <details className="mt-4 rounded-md border border-dashed border-gray-300">
            <summary className="cursor-pointer px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900">
              + Add advisor
            </summary>
            <ContactForm action={handleAddAdvisor} submitLabel="Add advisor" idPrefix="advisor" />
          </details>
        )}
      </div>

      {/* Guardians */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-gray-900">
          Parents / Guardians
        </h2>
        {athlete.guardians.length === 0 ? (
          <p className="text-sm text-gray-500">No guardians linked.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {athlete.guardians.map((g) => (
              <li key={g.id} className="py-3">
                <p className="text-sm font-medium text-gray-900">{g.name}</p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {g.relationship}
                </p>
                {(g.contactEmail ?? g.contactPhone) && (
                  <p className="mt-0.5 text-xs text-gray-500">
                    {g.contactEmail}
                    {g.contactEmail && g.contactPhone ? " · " : ""}
                    {g.contactPhone}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-gray-500">
                  {g.userId ? "Login linked." : "No login linked yet."}
                </p>
                {canUpdate && (
                  <form action={handleGrantGuardian} className="mt-2 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="guardianId" value={g.id} />
                    <select
                      name="accessScope"
                      defaultValue="MINOR_GUARDIAN"
                      className="rounded-md border border-gray-300 px-2 py-1 text-xs"
                    >
                      <option value="NONE">No access</option>
                      <option value="MINOR_GUARDIAN">Minor guardian</option>
                      <option value="ADULT_EXPLICIT">Adult explicit</option>
                    </select>
                    <label className="flex items-center gap-1 text-xs text-gray-600">
                      <input type="checkbox" name="portalAuthorized" defaultChecked />
                      Authorize portal
                    </label>
                    <button
                      type="submit"
                      className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700"
                    >
                      Save access
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {canUpdate && (
          <details className="mt-4 rounded-md border border-dashed border-gray-300">
            <summary className="cursor-pointer px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900">
              + Add guardian
            </summary>
            <ContactForm
              action={handleAddGuardian}
              submitLabel="Add guardian"
              idPrefix="guardian"
            />
          </details>
        )}
        {canUpdate && (
          <form action={handleLinkPortal} className="mt-4 flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="portal-email" className="mb-1 block text-xs font-medium text-gray-700">
                Athlete login email
              </label>
              <input
                id="portal-email"
                name="email"
                type="email"
                required
                className="rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700"
            >
              Link athlete portal
            </button>
          </form>
        )}
      </div>

      {/* Notes */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-gray-900">
          Internal notes
        </h2>
        {athlete.notes.length === 0 ? (
          <p className="text-sm text-gray-500">No notes yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {athlete.notes.map((n) => (
              <li key={n.id} className="py-3">
                <p className="text-sm text-gray-900">{n.body}</p>
                <p className="mt-1 text-xs text-gray-500">
                  {n.authorName} · {formatDate(n.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
        {canUpdate && (
          <details className="mt-4 rounded-md border border-dashed border-gray-300">
            <summary className="cursor-pointer px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900">
              + Add note
            </summary>
            <form
              action={handleAddNote}
              className="space-y-3 px-4 pb-4 pt-3"
            >
              <div>
                <label
                  htmlFor="note-body"
                  className="mb-1 block text-xs font-medium text-gray-700"
                >
                  Note <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="note-body"
                  name="body"
                  rows={3}
                  required
                  maxLength={5000}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
                />
              </div>
              <button
                type="submit"
                className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700"
              >
                Save note
              </button>
            </form>
          </details>
        )}
      </div>

      {/* Deals quick-access */}
      <div className="rounded-lg border bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Deals</h2>
          <Link
            href={`/dashboard/athletes/${athleteId}/deals`}
            className="text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            View all deals →
          </Link>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          Manage NIL deals and track their intake status for this athlete.
        </p>
        {canUpdate && (
          <Link
            href={`/dashboard/athletes/${athleteId}/deals/new`}
            className="mt-3 inline-block rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700"
          >
            Open new deal
          </Link>
        )}
      </div>

      {/* Documents (read-only listing) */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-gray-900">
          Linked documents
        </h2>
        {athlete.documents.length === 0 ? (
          <p className="text-sm text-gray-500">
            No documents linked to this athlete.
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {athlete.documents.map((d) => (
              <li key={d.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {d.filename}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {d.mimeType} · {formatBytes(d.sizeBytes)} ·{" "}
                    {formatDate(d.createdAt)}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    d.extractionStatus === "DONE"
                      ? "bg-green-100 text-green-800"
                      : d.extractionStatus === "FAILED"
                        ? "bg-red-100 text-red-800"
                        : d.extractionStatus === "PROCESSING"
                          ? "bg-yellow-100 text-yellow-800"
                          : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {d.extractionStatus}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ─── Shared sub-form for advisor / guardian ───────────────────────────────────

function ContactForm({
  action,
  submitLabel,
  idPrefix,
}: {
  action: (formData: FormData) => Promise<void>;
  submitLabel: string;
  idPrefix: string;
}) {
  return (
    <form action={action} className="space-y-3 px-4 pb-4 pt-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${idPrefix}-name`}
            className="mb-1 block text-xs font-medium text-gray-700"
          >
            Name <span className="text-red-500">*</span>
          </label>
          <input
            id={`${idPrefix}-name`}
            name="name"
            type="text"
            required
            maxLength={200}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-relationship`}
            className="mb-1 block text-xs font-medium text-gray-700"
          >
            Relationship <span className="text-red-500">*</span>
          </label>
          <input
            id={`${idPrefix}-relationship`}
            name="relationship"
            type="text"
            required
            maxLength={100}
            placeholder="e.g. Primary Agent, Parent"
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-email`}
            className="mb-1 block text-xs font-medium text-gray-700"
          >
            Email
          </label>
          <input
            id={`${idPrefix}-email`}
            name="contactEmail"
            type="email"
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-phone`}
            className="mb-1 block text-xs font-medium text-gray-700"
          >
            Phone
          </label>
          <input
            id={`${idPrefix}-phone`}
            name="contactPhone"
            type="tel"
            maxLength={20}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </div>
      </div>
      <button
        type="submit"
        className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700"
      >
        {submitLabel}
      </button>
    </form>
  );
}

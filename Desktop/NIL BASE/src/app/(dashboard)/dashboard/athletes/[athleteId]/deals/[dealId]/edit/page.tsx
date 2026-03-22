/**
 * Deal edit page — /dashboard/athletes/[athleteId]/deals/[dealId]/edit
 *
 * Allows updating deal terms. Also shows revision history.
 * Requires deal:update permission.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/modules/orgs";
import { getAthleteById } from "@/modules/athletes";
import { getDealById, listDealRevisionHistory } from "@/modules/deals";
import { updateDealAction } from "@/modules/deals/actions";
import { canPerform } from "@/lib/permissions";

function formatDate(date: Date | null): string {
  if (!date) return "";
  return date.toISOString().slice(0, 10);
}

function formatDateDisplay(date: Date): string {
  return date.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function DealEditPage({
  params,
}: {
  params: Promise<{ athleteId: string; dealId: string }>;
}) {
  const { athleteId, dealId } = await params;
  const orgCtx = await requireActiveOrganization();
  const athlete = await getAthleteById(orgCtx.orgId, athleteId);

  if (!athlete) notFound();

  const deal = await getDealById(orgCtx.orgId, dealId);
  if (!deal) notFound();

  if (!canPerform(orgCtx.role, "deal:update")) {
    return (
      <div className="rounded-lg border bg-white p-6">
        <p className="text-sm text-gray-700">
          You do not have permission to edit deals.
        </p>
      </div>
    );
  }

  const revisions = await listDealRevisionHistory(orgCtx.orgId, dealId);

  async function handleUpdate(formData: FormData) {
    "use server";
    const result = await updateDealAction(orgCtx.orgId, dealId, formData);
    if (result.data) {
      redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Link href="/dashboard/athletes" className="hover:text-gray-700">
            Athletes
          </Link>
          <span>/</span>
          <Link href={`/dashboard/athletes/${athleteId}`} className="hover:text-gray-700">
            {athlete.firstName} {athlete.lastName}
          </Link>
          <span>/</span>
          <Link
            href={`/dashboard/athletes/${athleteId}/deals`}
            className="hover:text-gray-700"
          >
            Deals
          </Link>
          <span>/</span>
          <Link
            href={`/dashboard/athletes/${athleteId}/deals/${dealId}`}
            className="hover:text-gray-700"
          >
            {deal.title}
          </Link>
          <span>/</span>
          <span className="text-gray-900">Edit</span>
        </div>
        <h1 className="mt-1 text-2xl font-semibold text-gray-900">Edit deal</h1>
      </div>

      {/* Edit form */}
      <div className="rounded-lg border bg-white p-6">
        <form action={handleUpdate} className="space-y-5">
          {/* Title */}
          <div>
            <label htmlFor="title" className="block text-sm font-medium text-gray-700">
              Deal title
            </label>
            <input
              id="title"
              name="title"
              type="text"
              defaultValue={deal.title}
              maxLength={200}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
            />
          </div>

          {/* Counterparty */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="counterpartyName"
                className="block text-sm font-medium text-gray-700"
              >
                Counterparty name
              </label>
              <input
                id="counterpartyName"
                name="counterpartyName"
                type="text"
                defaultValue={deal.counterpartyName ?? ""}
                maxLength={200}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              />
            </div>
            <div>
              <label
                htmlFor="counterpartyType"
                className="block text-sm font-medium text-gray-700"
              >
                Counterparty type
              </label>
              <input
                id="counterpartyType"
                name="counterpartyType"
                type="text"
                defaultValue={deal.counterpartyType ?? ""}
                maxLength={100}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              />
            </div>
          </div>

          {/* Category & Source */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="category" className="block text-sm font-medium text-gray-700">
                Category
              </label>
              <select
                id="category"
                name="category"
                defaultValue={deal.category}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              >
                <option value="ENDORSEMENT">Endorsement</option>
                <option value="APPEARANCE">Appearance</option>
                <option value="SOCIAL_MEDIA">Social Media</option>
                <option value="LICENSING">Licensing</option>
                <option value="ASSOCIATED_ENTITY">Associated Entity</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="sourceTag" className="block text-sm font-medium text-gray-700">
                Source
              </label>
              <select
                id="sourceTag"
                name="sourceTag"
                defaultValue={deal.sourceTag}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              >
                <option value="MANUAL">Manual</option>
                <option value="EMAIL">Email</option>
                <option value="DM">DM</option>
                <option value="INTAKE_FORM">Intake Form</option>
                <option value="DOCUMENT_UPLOAD">Document Upload</option>
              </select>
            </div>
          </div>

          {/* Compensation */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="compensationStructure"
                className="block text-sm font-medium text-gray-700"
              >
                Compensation structure
              </label>
              <select
                id="compensationStructure"
                name="compensationStructure"
                defaultValue={deal.compensationStructure ?? ""}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              >
                <option value="">Not set</option>
                <option value="FLAT_FEE">Flat Fee</option>
                <option value="ROYALTY">Royalty</option>
                <option value="EQUITY">Equity</option>
                <option value="IN_KIND">In-Kind</option>
                <option value="HYBRID">Hybrid</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="compensationValue"
                className="block text-sm font-medium text-gray-700"
              >
                Compensation value ($)
              </label>
              <input
                id="compensationValue"
                name="compensationValue"
                type="number"
                defaultValue={deal.compensationValue ?? ""}
                min="0"
                step="0.01"
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              />
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="startDate" className="block text-sm font-medium text-gray-700">
                Start date
              </label>
              <input
                id="startDate"
                name="startDate"
                type="date"
                defaultValue={formatDate(deal.startDate)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              />
            </div>
            <div>
              <label htmlFor="endDate" className="block text-sm font-medium text-gray-700">
                End date
              </label>
              <input
                id="endDate"
                name="endDate"
                type="date"
                defaultValue={formatDate(deal.endDate)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              />
            </div>
            <div>
              <label htmlFor="dueDate" className="block text-sm font-medium text-gray-700">
                Review due date
              </label>
              <input
                id="dueDate"
                name="dueDate"
                type="date"
                defaultValue={formatDate(deal.dueDate)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              />
            </div>
          </div>

          {/* Change note */}
          <div>
            <label htmlFor="changeNote" className="block text-sm font-medium text-gray-700">
              Change note (optional)
            </label>
            <input
              id="changeNote"
              name="changeNote"
              type="text"
              maxLength={500}
              placeholder="Briefly describe what changed"
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
            >
              Save changes
            </button>
            <Link
              href={`/dashboard/athletes/${athleteId}/deals/${dealId}`}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>

      {/* Revision history */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="text-base font-semibold text-gray-900">Revision history</h2>
        {revisions.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">No revisions recorded yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {revisions.map((r) => (
              <li
                key={r.id}
                className="flex items-start gap-3 text-sm text-gray-700"
              >
                <span className="shrink-0 rounded bg-gray-100 px-2 py-0.5 text-xs font-mono text-gray-500">
                  v{r.revisionNumber}
                </span>
                <div>
                  <p className="text-xs text-gray-500">
                    {formatDateDisplay(r.createdAt)}
                    {r.changeNote ? ` — ${r.changeNote}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

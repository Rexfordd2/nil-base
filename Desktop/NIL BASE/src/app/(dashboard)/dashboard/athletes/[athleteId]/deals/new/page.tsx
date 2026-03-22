/**
 * New deal page — /dashboard/athletes/[athleteId]/deals/new
 *
 * Intake form for creating a new deal linked to an athlete.
 * Requires deal:create permission.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/modules/orgs";
import { getAthleteById } from "@/modules/athletes";
import { createDealAction } from "@/modules/deals/actions";
import { canPerform } from "@/lib/permissions";

export default async function NewDealPage({
  params,
}: {
  params: Promise<{ athleteId: string }>;
}) {
  const { athleteId } = await params;
  const orgCtx = await requireActiveOrganization();
  const athlete = await getAthleteById(orgCtx.orgId, athleteId);

  if (!athlete) {
    notFound();
  }

  if (!canPerform(orgCtx.role, "deal:create")) {
    return (
      <div className="rounded-lg border bg-white p-6">
        <p className="text-sm text-gray-700">
          You do not have permission to create deals.
        </p>
      </div>
    );
  }

  async function handleCreate(formData: FormData) {
    "use server";
    const result = await createDealAction(orgCtx.orgId, athleteId, formData);
    if (result.data) {
      redirect(`/dashboard/athletes/${athleteId}/deals/${result.data.id}`);
    }
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Link href="/dashboard/athletes" className="hover:text-gray-700">
            Athletes
          </Link>
          <span>/</span>
          <Link
            href={`/dashboard/athletes/${athleteId}`}
            className="hover:text-gray-700"
          >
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
          <span className="text-gray-900">New</span>
        </div>
        <h1 className="mt-1 text-2xl font-semibold text-gray-900">New deal</h1>
        <p className="mt-1 text-sm text-gray-500">
          For {athlete.firstName} {athlete.lastName}
        </p>
      </div>

      {/* Form */}
      <div className="rounded-lg border bg-white p-6">
        <form action={handleCreate} className="space-y-5">
          {/* Title */}
          <div>
            <label htmlFor="title" className="block text-sm font-medium text-gray-700">
              Deal title <span className="text-red-500">*</span>
            </label>
            <input
              id="title"
              name="title"
              type="text"
              required
              maxLength={200}
              placeholder="e.g. Nike Endorsement Q3 2026"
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
                Counterparty name <span className="text-red-500">*</span>
              </label>
              <input
                id="counterpartyName"
                name="counterpartyName"
                type="text"
                required
                maxLength={200}
                placeholder="e.g. Nike Inc."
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
                maxLength={100}
                placeholder="e.g. Brand, Agency, Collective"
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              />
            </div>
          </div>

          {/* Category & Source Tag */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="category" className="block text-sm font-medium text-gray-700">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                id="category"
                name="category"
                required
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              >
                <option value="">Select category</option>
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
                Source <span className="text-red-500">*</span>
              </label>
              <select
                id="sourceTag"
                name="sourceTag"
                required
                defaultValue="MANUAL"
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
                min="0"
                step="0.01"
                placeholder="0.00"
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
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
            >
              Create deal
            </button>
            <Link
              href={`/dashboard/athletes/${athleteId}/deals`}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}

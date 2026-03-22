/**
 * Create athlete page — /dashboard/athletes/new
 *
 * Plain server form. Requires athlete:create permission (ADVISOR or higher).
 * On success, redirects to the new athlete's detail page.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireActiveOrganization } from "@/modules/orgs";
import { createAthleteAction } from "@/modules/athletes/actions";
import { canPerform } from "@/lib/permissions";

export default async function NewAthletePage() {
  const orgCtx = await requireActiveOrganization();

  if (!canPerform(orgCtx.role, "athlete:create")) {
    return (
      <div className="rounded-lg border bg-white p-6">
        <p className="text-sm text-gray-600">
          You do not have permission to create athlete records.
        </p>
      </div>
    );
  }

  async function handleCreate(formData: FormData) {
    "use server";
    const result = await createAthleteAction(orgCtx.orgId, formData);
    if (result.data) {
      redirect(`/dashboard/athletes/${result.data.id}`);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">New athlete</h1>
        <p className="mt-1 text-sm text-gray-600">
          Create a new athlete record for {orgCtx.orgName}.
        </p>
      </div>

      <div className="rounded-lg border bg-white p-6">
        <AthleteForm action={handleCreate} />
      </div>
    </div>
  );
}

function AthleteForm({
  action,
  defaultValues,
}: {
  action: (formData: FormData) => Promise<void>;
  defaultValues?: {
    firstName?: string;
    lastName?: string;
    sport?: string;
    position?: string;
    dateOfBirth?: string;
    eligibilityStatus?: string;
  };
}) {
  return (
    <form action={action} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="firstName"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            First name <span className="text-red-500">*</span>
          </label>
          <input
            id="firstName"
            name="firstName"
            type="text"
            required
            maxLength={100}
            defaultValue={defaultValues?.firstName}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </div>

        <div>
          <label
            htmlFor="lastName"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Last name <span className="text-red-500">*</span>
          </label>
          <input
            id="lastName"
            name="lastName"
            type="text"
            required
            maxLength={100}
            defaultValue={defaultValues?.lastName}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </div>

        <div>
          <label
            htmlFor="sport"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Sport <span className="text-red-500">*</span>
          </label>
          <input
            id="sport"
            name="sport"
            type="text"
            required
            maxLength={100}
            placeholder="e.g. Football, Basketball"
            defaultValue={defaultValues?.sport}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </div>

        <div>
          <label
            htmlFor="position"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Position
          </label>
          <input
            id="position"
            name="position"
            type="text"
            maxLength={100}
            placeholder="e.g. Quarterback, Point Guard"
            defaultValue={defaultValues?.position}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </div>

        <div>
          <label
            htmlFor="dateOfBirth"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Date of birth
          </label>
          <input
            id="dateOfBirth"
            name="dateOfBirth"
            type="date"
            defaultValue={defaultValues?.dateOfBirth}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </div>

        <div>
          <label
            htmlFor="eligibilityStatus"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Eligibility status <span className="text-red-500">*</span>
          </label>
          <select
            id="eligibilityStatus"
            name="eligibilityStatus"
            required
            defaultValue={defaultValues?.eligibilityStatus ?? "ACTIVE"}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          >
            <option value="ACTIVE">Active</option>
            <option value="TRANSFERRED">Transferred</option>
            <option value="GRADUATED">Graduated</option>
            <option value="EXHAUSTED">Exhausted</option>
          </select>
        </div>
      </div>

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
        >
          Create athlete
        </button>
        <Link
          href="/dashboard/athletes"
          className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

export { AthleteForm };

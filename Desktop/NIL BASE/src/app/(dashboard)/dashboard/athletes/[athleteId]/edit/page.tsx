/**
 * Edit athlete page — /dashboard/athletes/[athleteId]/edit
 *
 * Pre-populated profile edit form. Requires athlete:update permission.
 * On success, redirects back to the detail page.
 */
import { notFound, redirect } from "next/navigation";
import { calendarDateIso } from "@/lib/calendar-date";
import Link from "next/link";
import { requireActiveOrganization } from "@/modules/orgs";
import { getAthleteById } from "@/modules/athletes";
import { updateAthleteAction } from "@/modules/athletes/actions";
import { canPerform } from "@/lib/permissions";

export default async function EditAthletePage({
  params,
}: {
  params: Promise<{ athleteId: string }>;
}) {
  const { athleteId } = await params;
  const orgCtx = await requireActiveOrganization();

  if (!canPerform(orgCtx.role, "athlete:update")) {
    return (
      <div className="rounded-lg border bg-white p-6">
        <p className="text-sm text-gray-600">
          You do not have permission to edit athlete records.
        </p>
      </div>
    );
  }

  const athlete = await getAthleteById(orgCtx.orgId, athleteId);
  if (!athlete) {
    notFound();
  }

  async function handleUpdate(formData: FormData) {
    "use server";
    const result = await updateAthleteAction(
      orgCtx.orgId,
      athleteId,
      formData,
    );
    if (result.data) {
      redirect(`/dashboard/athletes/${athleteId}`);
    }
  }

  const dobValue = athlete.dateOfBirth
    ? calendarDateIso(athlete.dateOfBirth)
    : "";

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Link href="/dashboard/athletes" className="hover:text-gray-900">
            Athletes
          </Link>
          <span>/</span>
          <Link
            href={`/dashboard/athletes/${athleteId}`}
            className="hover:text-gray-900"
          >
            {athlete.firstName} {athlete.lastName}
          </Link>
          <span>/</span>
          <span className="text-gray-700">Edit</span>
        </div>
        <h1 className="mt-2 text-xl font-semibold text-gray-900">
          Edit {athlete.firstName} {athlete.lastName}
        </h1>
      </div>

      <div className="rounded-lg border bg-white p-6">
        <form action={handleUpdate} className="space-y-4">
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
                defaultValue={athlete.firstName}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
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
                defaultValue={athlete.lastName}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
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
                defaultValue={athlete.sport}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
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
                defaultValue={athlete.position ?? ""}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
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
                defaultValue={dobValue}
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
                defaultValue={athlete.eligibilityStatus}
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
              Save changes
            </button>
            <Link
              href={`/dashboard/athletes/${athleteId}`}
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

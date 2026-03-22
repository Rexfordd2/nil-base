/**
 * Athlete list page — /dashboard/athletes
 *
 * Shows all athletes for the active org with an empty state and a create link.
 * Requires athlete:read permission. Create link is only shown to users with
 * athlete:create permission (ADVISOR or higher).
 */
import Link from "next/link";
import { requireActiveOrganization } from "@/modules/orgs";
import { listAthletesForOrganization } from "@/modules/athletes";
import { canPerform } from "@/lib/permissions";
import { ForbiddenError } from "@/lib/errors";

const eligibilityLabel: Record<string, string> = {
  ACTIVE: "Active",
  TRANSFERRED: "Transferred",
  GRADUATED: "Graduated",
  EXHAUSTED: "Exhausted",
};

export default async function AthletesPage() {
  const orgCtx = await requireActiveOrganization();

  // Server-side permission gate — VIEWER and above can read athletes.
  if (!canPerform(orgCtx.role, "athlete:read")) {
    throw new ForbiddenError("You do not have permission to view athletes.");
  }

  const athletes = await listAthletesForOrganization(orgCtx.orgId);
  const canCreate = canPerform(orgCtx.role, "athlete:create");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Athletes</h1>
          <p className="mt-1 text-sm text-gray-600">
            Athlete records for {orgCtx.orgName}.
          </p>
        </div>
        {canCreate && (
          <Link
            href="/dashboard/athletes/new"
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
          >
            New athlete
          </Link>
        )}
      </div>

      <div className="rounded-lg border bg-white">
        {athletes.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-gray-900">
              No athletes yet.
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {canCreate
                ? "Add your first athlete record to get started."
                : "No athlete records have been created for this organization."}
            </p>
            {canCreate && (
              <Link
                href="/dashboard/athletes/new"
                className="mt-4 inline-block rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
              >
                Add athlete
              </Link>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {athletes.map((athlete) => (
              <li key={athlete.id}>
                <Link
                  href={`/dashboard/athletes/${athlete.id}`}
                  className="flex items-center justify-between px-6 py-4 hover:bg-gray-50"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {athlete.lastName}, {athlete.firstName}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {athlete.sport}
                      {athlete.position ? ` · ${athlete.position}` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      athlete.eligibilityStatus === "ACTIVE"
                        ? "bg-green-100 text-green-800"
                        : athlete.eligibilityStatus === "TRANSFERRED"
                          ? "bg-blue-100 text-blue-800"
                          : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {eligibilityLabel[athlete.eligibilityStatus] ??
                      athlete.eligibilityStatus}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

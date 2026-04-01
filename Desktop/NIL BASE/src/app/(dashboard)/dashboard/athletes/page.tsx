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
      <div className="nb-panel flex items-center justify-between p-5">
        <div>
          <p className="nb-kicker">Portable Athlete Records</p>
          <h1 className="mt-1 text-xl font-semibold text-slate-100">Athlete records</h1>
          <p className="mt-1 text-sm text-slate-300">
            Manage athlete continuity, active deals, and clearance context for {orgCtx.orgName}.
          </p>
        </div>
        {canCreate && (
          <Link
            href="/dashboard/athletes/new"
            className="rounded-md border border-slate-600 bg-slate-100 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-white"
          >
            New athlete
          </Link>
        )}
      </div>

      <div className="nb-panel overflow-hidden">
        {athletes.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-100">
              No athletes yet.
            </p>
            <p className="mt-1 text-sm text-slate-400">
              {canCreate
                ? "Add your first athlete record to begin intake and deal tracking."
                : "No athlete records have been created for this organization."}
            </p>
            {canCreate && (
              <Link
                href="/dashboard/athletes/new"
                className="mt-4 inline-block rounded-md border border-slate-600 bg-slate-100 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-white"
              >
                Add athlete
              </Link>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-800">
            {athletes.map((athlete) => (
              <li key={athlete.id}>
                <Link
                  href={`/dashboard/athletes/${athlete.id}`}
                  className="flex items-center justify-between px-6 py-4 hover:bg-slate-900/80"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-100">
                      {athlete.lastName}, {athlete.firstName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {athlete.sport}
                      {athlete.position ? ` · ${athlete.position}` : ""}
                    </p>
                  </div>
                  <span
                    className={`nb-status-chip ${
                      athlete.eligibilityStatus === "ACTIVE"
                        ? "border-emerald-700/60 bg-emerald-900/40 text-emerald-300"
                        : athlete.eligibilityStatus === "TRANSFERRED"
                          ? "border-amber-700/50 bg-amber-900/30 text-amber-300"
                          : "border-slate-700 bg-slate-900 text-slate-300"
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

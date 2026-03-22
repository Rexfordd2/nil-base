/**
 * Athlete deals list page — /dashboard/athletes/[athleteId]/deals
 *
 * Lists all deals associated with an athlete. Requires deal:read.
 * Operators with deal:create can open new deals from here.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/modules/orgs";
import { getAthleteById } from "@/modules/athletes";
import { listDealsForAthlete } from "@/modules/deals";
import { canPerform } from "@/lib/permissions";

const statusLabel: Record<string, string> = {
  DRAFT: "Draft",
  REVIEW: "In Review",
  NEEDS_INFO: "Needs Info",
  READY: "Ready",
  SUBMITTED: "Submitted",
  REVISED: "Revised",
  CLOSED: "Closed",
};

const statusColor: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-700",
  REVIEW: "bg-blue-100 text-blue-700",
  NEEDS_INFO: "bg-yellow-100 text-yellow-800",
  READY: "bg-green-100 text-green-700",
  SUBMITTED: "bg-purple-100 text-purple-700",
  REVISED: "bg-orange-100 text-orange-700",
  CLOSED: "bg-gray-200 text-gray-500",
};

const categoryLabel: Record<string, string> = {
  ENDORSEMENT: "Endorsement",
  APPEARANCE: "Appearance",
  SOCIAL_MEDIA: "Social Media",
  LICENSING: "Licensing",
  ASSOCIATED_ENTITY: "Associated Entity",
  OTHER: "Other",
};

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default async function AthleteDealsPage({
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

  const deals = await listDealsForAthlete(orgCtx.orgId, athleteId);
  const canCreate = canPerform(orgCtx.role, "deal:create");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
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
            <span className="text-gray-900">Deals</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-gray-900">
            {athlete.firstName} {athlete.lastName} — Deals
          </h1>
        </div>
        {canCreate && (
          <Link
            href={`/dashboard/athletes/${athleteId}/deals/new`}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
          >
            New deal
          </Link>
        )}
      </div>

      {/* Deals list */}
      {deals.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-gray-900">No deals yet</p>
          <p className="mt-1 text-sm text-gray-500">
            {canCreate
              ? "Open a new deal to start the intake process."
              : "No deals have been opened for this athlete."}
          </p>
          {canCreate && (
            <Link
              href={`/dashboard/athletes/${athleteId}/deals/new`}
              className="mt-4 inline-block rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
            >
              New deal
            </Link>
          )}
        </div>
      ) : (
        <div className="rounded-lg border bg-white">
          <ul className="divide-y divide-gray-100">
            {deals.map((deal) => (
              <li key={deal.id}>
                <Link
                  href={`/dashboard/athletes/${athleteId}/deals/${deal.id}`}
                  className="flex items-center justify-between px-6 py-4 hover:bg-gray-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900">
                      {deal.title}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {categoryLabel[deal.category] ?? deal.category}
                      {deal.counterpartyName ? ` · ${deal.counterpartyName}` : ""}
                      {" · "}Updated {formatDate(deal.updatedAt)}
                    </p>
                  </div>
                  <span
                    className={`ml-4 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      statusColor[deal.status] ?? "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {statusLabel[deal.status] ?? deal.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

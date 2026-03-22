/**
 * Dashboard home page — the org-scoped landing screen.
 *
 * Shows the current org, current user's role, and safe placeholder navigation
 * for modules that will be built in subsequent phases.
 * Contains NO fake analytics, fake data cards, or fake business metrics.
 */
import { requireActiveOrganization } from "@/modules/orgs";
import { listOrganizationMembers } from "@/modules/orgs";

export default async function DashboardPage() {
  const orgCtx = await requireActiveOrganization();
  const members = await listOrganizationMembers(orgCtx.orgId);

  const roleLabel: Record<string, string> = {
    OWNER: "Owner",
    ADVISOR: "Advisor",
    REVIEWER: "Reviewer",
    VIEWER: "Viewer",
    ATHLETE: "Athlete",
  };

  const navItems = [
    { label: "Athletes", href: "/dashboard/athletes", status: "live" },
    { label: "Deals", href: "/deals", status: "coming-soon" },
    { label: "Documents", href: "/documents", status: "coming-soon" },
    { label: "Audit Log", href: "/audit", status: "coming-soon" },
  ] as const;

  return (
    <div className="space-y-8">
      {/* Org and role context */}
      <div className="rounded-lg border bg-white p-6">
        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500">
          Organization
        </p>
        <h1 className="mb-1 text-2xl font-semibold text-gray-900">
          {orgCtx.orgName}
        </h1>
        <p className="text-sm text-gray-600">
          Your role:{" "}
          <span className="font-medium text-gray-900">
            {roleLabel[orgCtx.role] ?? orgCtx.role}
          </span>
        </p>
      </div>

      {/* Team members */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-gray-900">
          Team ({members.length})
        </h2>
        {members.length === 0 ? (
          <p className="text-sm text-gray-500">No members yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {members.map((member) => (
              <li
                key={member.userId}
                className="flex items-center justify-between py-3"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {member.name}
                  </p>
                  <p className="text-xs text-gray-500">{member.email}</p>
                </div>
                <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
                  {roleLabel[member.role] ?? member.role}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Future module navigation — placeholder only, no fake data */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-gray-900">
          Modules
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {navItems.map((item) =>
            item.status === "live" ? (
              <li key={item.label}>
                <a
                  href={item.href}
                  className="flex flex-col rounded-md border border-gray-200 p-4 hover:bg-gray-50"
                >
                  <span className="mb-1 text-sm font-medium text-gray-900">
                    {item.label}
                  </span>
                  <span className="text-xs text-gray-500">Active →</span>
                </a>
              </li>
            ) : (
              <li key={item.label}>
                <div className="flex flex-col rounded-md border border-dashed border-gray-200 p-4 opacity-50">
                  <span className="mb-1 text-sm font-medium text-gray-700">
                    {item.label}
                  </span>
                  <span className="text-xs text-gray-400">Coming soon</span>
                </div>
              </li>
            ),
          )}
        </ul>
      </div>
    </div>
  );
}

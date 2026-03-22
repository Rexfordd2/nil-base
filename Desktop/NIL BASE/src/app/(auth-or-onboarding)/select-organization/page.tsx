/**
 * Select organization page — shown when a user has multiple org memberships
 * but no active org set (or their active org membership was revoked).
 *
 * No silent defaulting. The user must make an explicit choice.
 */
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { listMembershipsForUser } from "@/modules/users-and-membership";
import { setActiveOrganizationAction } from "@/modules/orgs/actions";

export default async function SelectOrganizationPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const memberships = await listMembershipsForUser(user.userId);

  if (memberships.length === 0) {
    redirect("/onboarding");
  }

  return (
    <div className="rounded-lg border bg-white p-8 shadow-sm">
      <h1 className="mb-2 text-xl font-semibold text-gray-900">
        Select an organization
      </h1>
      <p className="mb-6 text-sm text-gray-600">
        You are a member of {memberships.length} organization
        {memberships.length !== 1 ? "s" : ""}. Choose which one to work in.
      </p>

      <ul className="flex flex-col gap-2">
        {memberships.map((m) => (
          <li key={m.orgId}>
            <SelectOrgButton orgId={m.orgId} orgName={m.orgName} role={m.role} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function SelectOrgButton({
  orgId,
  orgName,
  role,
}: {
  orgId: string;
  orgName: string;
  role: string;
}) {
  async function handleSelect() {
    "use server";
    const result = await setActiveOrganizationAction(orgId);
    if (result.data) {
      redirect("/dashboard");
    }
  }

  return (
    <form action={handleSelect}>
      <button
        type="submit"
        className="flex w-full items-center justify-between rounded-md border border-gray-200 px-4 py-3 text-left text-sm hover:border-gray-900 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
      >
        <span className="font-medium text-gray-900">{orgName}</span>
        <span className="text-xs text-gray-500">{role}</span>
      </button>
    </form>
  );
}

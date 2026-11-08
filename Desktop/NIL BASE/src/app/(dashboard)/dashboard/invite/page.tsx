/**
 * Invite teammate page — persists a real invitation record and emits an audit event.
 * Requires org:manage permission (OWNER only).
 */
import { redirect } from "next/navigation";
import { requireActiveOrganization, listOrganizationInvitations } from "@/modules/orgs";
import { inviteMemberAction } from "@/modules/orgs/actions";
import { canPerform } from "@/lib/permissions";

export default async function InviteTeammatePage() {
  const orgCtx = await requireActiveOrganization();

  const canInvite = canPerform(orgCtx.role, "org:manage");

  const invitations = canInvite
    ? await listOrganizationInvitations(orgCtx.orgId)
    : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Invite teammate</h1>
        <p className="mt-1 text-sm text-gray-600">
          Invite a teammate to join {orgCtx.orgName}.
        </p>
      </div>

      {!canInvite ? (
        <div className="rounded-lg border bg-white p-6">
          <p className="text-sm text-gray-600">
            Only org owners can invite teammates.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border bg-white p-6">
          <h2 className="mb-4 text-base font-semibold text-gray-900">
            Send an invitation
          </h2>
          <InviteForm orgId={orgCtx.orgId} />
        </div>
      )}

      {invitations.length > 0 && (
        <div className="rounded-lg border bg-white p-6">
          <h2 className="mb-4 text-base font-semibold text-gray-900">
            Pending invitations
          </h2>
          <ul className="divide-y divide-gray-100">
            {invitations
              .filter((inv) => inv.status === "PENDING")
              .map((inv) => (
                <li
                  key={inv.id}
                  className="flex items-center justify-between py-3"
                >
                  <span className="text-sm text-gray-900">{inv.email}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-500">{inv.role}</span>
                    <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800">
                      Pending
                    </span>
                  </div>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function InviteForm({ orgId }: { orgId: string }) {
  async function handleInvite(formData: FormData) {
    "use server";
    const result = await inviteMemberAction(orgId, formData);
    if (result.data) {
      redirect("/dashboard/invite");
    }
  }

  return (
    <form action={handleInvite} className="flex flex-col gap-4">
      <div>
        <label
          htmlFor="email"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          placeholder="colleague@example.com"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
        />
      </div>

      <div>
        <label
          htmlFor="role"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Role
        </label>
        <select
          id="role"
          name="role"
          required
          defaultValue="ADVISOR"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
        >
          <option value="ADVISOR">Advisor</option>
          <option value="REVIEWER">Reviewer</option>
          <option value="VIEWER">Viewer</option>
          <option value="ATHLETE">Athlete</option>
        </select>
      </div>

      <button
        type="submit"
        className="mt-2 rounded-md bg-gray-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
      >
        Send invitation
      </button>
    </form>
  );
}

/**
 * Onboarding page — shown to authenticated users who have no org memberships yet.
 *
 * Presents the choice to create a new org or acknowledge that an invite is pending.
 * Does not auto-route to a default org.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { listMembershipsForUser } from "@/modules/users-and-membership";

export default async function OnboardingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const memberships = await listMembershipsForUser(user.userId);
  if (memberships.length > 0) {
    redirect(user.activeOrganizationId ? "/dashboard" : "/select-organization");
  }

  return (
    <div className="rounded-lg border bg-white p-8 shadow-sm">
      <h1 className="mb-2 text-xl font-semibold text-gray-900">
        Welcome to NIL Base
      </h1>
      <p className="mb-6 text-sm text-gray-600">
        You are not a member of any organization yet. Create a new org or wait
        for a teammate to invite you.
      </p>

      <div className="flex flex-col gap-3">
        <Link
          href="/create-organization"
          className="flex items-center justify-center rounded-md bg-gray-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
        >
          Create an organization
        </Link>
        <p className="text-center text-xs text-gray-500">
          Already invited? Accept the invitation in your email and then sign in
          again to access the org.
        </p>
      </div>
    </div>
  );
}

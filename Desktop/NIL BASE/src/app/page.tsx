/**
 * Root page — resolves auth + org state and redirects to the correct location.
 *
 * Routing rules (in order):
 *   1. No Clerk session → /sign-in  (handled by middleware, this is a fallback)
 *   2. Clerk session but no internal User record → /onboarding  (webhook may be pending)
 *   3. Internal user with no org memberships → /onboarding
 *   4. Internal user with memberships but no active org selected → /select-organization
 *   5. Internal user with an active org and valid membership → /dashboard
 *
 * No silent defaulting to the first org. Rule 4 is always enforced.
 */
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { listMembershipsForUser } from "@/modules/users-and-membership";
import { getMembershipForOrg } from "@/modules/users-and-membership";

export default async function RootPage() {
  const user = await getCurrentUser();

  // Middleware should have redirected unauthenticated users, but handle gracefully.
  if (!user) {
    redirect("/sign-in");
  }

  const memberships = await listMembershipsForUser(user.userId);

  if (memberships.length === 0) {
    redirect("/onboarding");
  }

  // User has memberships but no active org chosen → force explicit selection.
  if (!user.activeOrganizationId) {
    redirect("/select-organization");
  }

  // Verify active org membership is still valid (may have been revoked).
  const activeMembership = await getMembershipForOrg(
    user.activeOrganizationId,
    user.userId,
  );

  if (!activeMembership) {
    redirect("/select-organization");
  }

  redirect("/dashboard");
}

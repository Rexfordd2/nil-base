import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { SalesLandingPage } from "@/components/sales/sales-landing-page";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { listMembershipsForUser } from "@/modules/users-and-membership";
import { getMembershipForOrg } from "@/modules/users-and-membership";

export default async function AuthenticatedHome() {
  const { userId: clerkUserId } = await auth();
  if (!clerkUserId) {
    return <MarketingLandingPage />;
  }

  const user = await getCurrentUser();

  // Clerk user exists but internal user sync is pending.
  if (!user) {
    redirect("/onboarding");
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

function MarketingLandingPage() {
  return <SalesLandingPage />;
}

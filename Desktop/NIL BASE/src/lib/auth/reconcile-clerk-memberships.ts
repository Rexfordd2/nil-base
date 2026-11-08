import { clerkClient } from "@clerk/nextjs/server";
import { mapClerkRole } from "@/modules/clerk-webhooks/process-event";
import { syncMembershipFromClerkWebhook } from "@/modules/users-and-membership";
import { db } from "@/lib/database";
import { logger } from "@/lib/observability";

/**
 * Apply a pending local invitation when Clerk already shows the user as a
 * member. This covers local development, where the Clerk webhook cannot reach
 * the machine. The invitation still chooses the role. A Clerk membership
 * without an invitation stays at the mapped Clerk role.
 */
export async function reconcileInvitedMemberships(user: {
  clerkUserId: string;
  email: string;
}): Promise<void> {
  const pending = await db.orgInvitation.count({
    where: { email: user.email, status: "PENDING" },
  });
  if (pending === 0) return;

  try {
    const clerk = await clerkClient();
    const memberships = await clerk.users.getOrganizationMembershipList({
      userId: user.clerkUserId,
      limit: 20,
    });
    for (const membership of memberships.data) {
      const role = mapClerkRole(membership.role);
      const clerkOrgId = membership.organization.id;
      if (!role || !clerkOrgId) continue;
      await syncMembershipFromClerkWebhook({
        clerkOrgId,
        clerkUserId: user.clerkUserId,
        role,
      });
    }
  } catch (error) {
    logger.warn("auth.reconcileInvitedMemberships failed", {
      err: error instanceof Error ? error.message : String(error),
    });
  }
}

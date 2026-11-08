import { clerkClient } from "@clerk/nextjs/server";
import { mapClerkRole } from "@/modules/clerk-webhooks/process-event";
import { syncOrgFromClerkWebhook } from "@/modules/orgs";
import { syncMembershipFromClerkWebhook } from "@/modules/users-and-membership";
import { logger } from "@/lib/observability";

/**
 * Copy the user's existing Clerk organizations into this database.
 * A fresh hosted database has not received the original webhooks.
 * A pending local invitation still chooses the role. Otherwise the mapped
 * Clerk role is stored.
 */
export async function reconcileInvitedMemberships(user: {
  clerkUserId: string;
  email: string;
}): Promise<void> {
  try {
    const clerk = await clerkClient();
    const memberships = await clerk.users.getOrganizationMembershipList({
      userId: user.clerkUserId,
      limit: 20,
    });
    for (const membership of memberships.data) {
      const role = mapClerkRole(membership.role);
      const clerkOrgId = membership.organization.id;
      const name = membership.organization.name;
      if (!role || !clerkOrgId || !name) continue;
      await syncOrgFromClerkWebhook({ clerkOrgId, name });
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

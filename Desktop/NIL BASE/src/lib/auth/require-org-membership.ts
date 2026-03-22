/**
 * requireOrgMembership — resolves the current user's membership in the given org.
 *
 * Call at the top of every server action and route handler that touches org-owned data.
 * This is the primary entry point for establishing a trusted server-side context.
 *
 * There is no silent fallback to a default org. If orgId is empty, or if the current
 * user is not a member of the specified org, this throws immediately.
 *
 * Throws UnauthenticatedError when:
 * - There is no active Clerk session.
 * - The Clerk user has no linked internal User record.
 *
 * Throws ForbiddenError when:
 * - orgId is empty or not provided.
 * - The current user has no OrgMembership record for the given org.
 *
 * Usage in server actions:
 *   const ctx = await requireOrgMembership(params.orgId);
 *   assertPermission(ctx.role, "deal:create");
 *   // use ctx.orgId and ctx.user.userId in subsequent service calls
 */
import { getCurrentUser } from "./get-current-user";
import { UnauthenticatedError, ForbiddenError } from "@/lib/errors";
import { db } from "@/lib/database";
import type { ResolvedOrgContext, OrgRole } from "./types";

export async function requireOrgMembership(
  orgId: string,
): Promise<ResolvedOrgContext> {
  if (!orgId) {
    throw new ForbiddenError(
      "No organization context provided. Org ID is required.",
    );
  }

  const user = await getCurrentUser();

  if (!user) {
    throw new UnauthenticatedError(
      "Authentication required. No authenticated user found in this session.",
    );
  }

  const membership = await db.organizationMembership.findUnique({
    where: {
      organizationId_userId: {
        organizationId: orgId,
        userId: user.userId,
      },
    },
    select: { role: true },
  });

  if (!membership) {
    throw new ForbiddenError(
      "You are not a member of this organization.",
    );
  }

  return {
    user,
    orgId,
    role: membership.role as OrgRole,
  };
}

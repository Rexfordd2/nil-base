/**
 * requireOrgAccess — combined membership resolution + permission assertion.
 *
 * Convenience wrapper around requireOrgMembership() + assertPermission() for the
 * common case where you want to resolve context and check a permission in one call.
 *
 * Use requireOrgMembership() + assertPermission() directly when you need to check
 * multiple permissions or apply conditional logic after resolving the context.
 *
 * Throws UnauthenticatedError if the user is not authenticated.
 * Throws ForbiddenError if the user is not a member of the org or lacks permission.
 */
import { requireOrgMembership } from "./require-org-membership";
import { assertPermission } from "@/lib/permissions";
import type { Permission } from "@/lib/permissions";
import type { ResolvedOrgContext } from "./types";

export async function requireOrgAccess(
  orgId: string,
  permission: Permission,
): Promise<ResolvedOrgContext> {
  const context = await requireOrgMembership(orgId);
  assertPermission(context.role, permission);
  return context;
}

export { ForbiddenError, UnauthenticatedError } from "@/lib/errors";

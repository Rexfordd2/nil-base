import type { OrgRole } from "@/lib/auth/types";
import type { Permission } from "./can-perform";
import { canPerform } from "./can-perform";
import { ForbiddenError } from "@/lib/errors";

/**
 * assertPermission — throws ForbiddenError if the role cannot perform the given action.
 *
 * This is the primary server-side permission enforcement function.
 * Call it immediately after requireOrgMembership() in every server action and service
 * that modifies org-owned data or accesses restricted views.
 *
 * Usage:
 *   const { user, orgId, role } = await requireOrgMembership(orgId);
 *   assertPermission(role, "deal:create");
 *   // ... proceed with the operation
 *
 * Rules:
 * - Never perform ad hoc role comparisons inline in page components.
 * - Never bypass this check with a "admin can do everything" shortcut unless
 *   the OWNER role is explicitly mapped in PERMISSION_MAP.
 */
export function assertPermission(role: OrgRole, permission: Permission): void {
  if (!canPerform(role, permission)) {
    throw new ForbiddenError(
      `Role "${role}" does not have permission to perform "${permission}"`,
    );
  }
}

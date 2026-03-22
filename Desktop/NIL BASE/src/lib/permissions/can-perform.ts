import type { OrgRole } from "@/lib/auth/types";

/**
 * Named permission actions for the MVP.
 *
 * These are the only permissions enforced in the current build.
 * Add new permissions here as features are built — never use raw strings in
 * service functions or route handlers.
 *
 * Naming convention: "<domain>:<action>"
 */
export type Permission =
  | "org:manage"
  | "athlete:create"
  | "athlete:read"
  | "athlete:update"
  | "deal:create"
  | "deal:read"
  | "deal:update"
  | "review:assign"
  | "review:resolve"
  | "document:upload"
  | "packet:generate"
  | "audit:read";

/**
 * Role hierarchy — lower index = higher privilege.
 * A role can do everything its own tier and higher tiers can do.
 */
export const ROLE_HIERARCHY: OrgRole[] = [
  "OWNER",
  "ADVISOR",
  "REVIEWER",
  "VIEWER",
  "ATHLETE",
];

/**
 * Returns true if `role` meets or exceeds the `minimum` privilege level.
 */
export function roleAtLeast(role: OrgRole, minimum: OrgRole): boolean {
  return ROLE_HIERARCHY.indexOf(role) <= ROLE_HIERARCHY.indexOf(minimum);
}

/**
 * PERMISSION_MAP — the authoritative source for what each permission requires.
 *
 * Each entry maps a named permission to the minimum role required to perform it.
 * A role with higher privilege than the minimum is also permitted.
 *
 * Hierarchy reminder: OWNER > ADVISOR > REVIEWER > VIEWER > ATHLETE
 */
const PERMISSION_MAP: Record<Permission, OrgRole> = {
  "org:manage": "OWNER",
  "athlete:create": "ADVISOR",
  "athlete:read": "VIEWER",
  "athlete:update": "ADVISOR",
  "deal:create": "ADVISOR",
  "deal:read": "VIEWER",
  "deal:update": "ADVISOR",
  "review:assign": "REVIEWER",
  "review:resolve": "REVIEWER",
  "document:upload": "ADVISOR",
  "packet:generate": "ADVISOR",
  "audit:read": "REVIEWER",
};

/**
 * canPerform — returns true if `role` has permission to perform `action`.
 *
 * Usage:
 *   if (!canPerform(role, "deal:create")) throw new ForbiddenError();
 *
 * Prefer assertPermission() in service functions so errors are thrown automatically.
 */
export function canPerform(role: OrgRole, permission: Permission): boolean {
  const minimum = PERMISSION_MAP[permission];
  return roleAtLeast(role, minimum);
}

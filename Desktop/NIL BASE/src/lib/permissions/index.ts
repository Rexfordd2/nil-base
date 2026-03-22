/**
 * Permissions adapter — role hierarchy, permission map, and enforcement helpers.
 *
 * Rules:
 * - No Clerk-specific code belongs here. Use OrgRole from @/lib/auth/types.
 * - Business modules call assertPermission() rather than comparing roles directly.
 *   This keeps all permission logic in one place and prevents ad hoc role comparisons.
 * - canPerform() is available for boolean checks (e.g. conditional UI rendering in
 *   server components). assertPermission() is for enforcement — it throws on denial.
 *
 * Role hierarchy (highest privilege first):
 *   OWNER > ADVISOR > REVIEWER > VIEWER > ATHLETE
 */
export { canPerform, roleAtLeast, ROLE_HIERARCHY } from "./can-perform";
export type { Permission } from "./can-perform";
export { assertPermission } from "./assert-permission";
/**
 * Auth adapter — thin boundary between Clerk and the rest of the application.
 *
 * Rules:
 * - Business domain modules MUST NOT import directly from @clerk/nextjs.
 *   They call functions from this adapter instead.
 * - This adapter is the ONLY place that reads Clerk session tokens.
 * - If we ever replace Clerk, only the files in this directory change.
 *
 * Auth context helpers (call order for typical server actions):
 *   1. requireOrgMembership(orgId) — resolves user + org membership
 *   2. assertPermission(role, permission) — enforces the required permission
 *
 * Or use the combined helper:
 *   requireOrgAccess(orgId, permission) — does both in one call
 *
 * For routes that only need authentication (no org context):
 *   requireAuthenticatedContext() — resolves user, throws if not signed in
 */
export type { AuthUser, OrgRole, OrgContext, ResolvedAuthContext, ResolvedOrgContext } from "./types";
export { getCurrentUser } from "./get-current-user";
export { requireAuthenticatedContext } from "./require-authenticated-context";
export { requireOrgMembership } from "./require-org-membership";
export { requireOrgAccess } from "./require-org-access";
export {
  requireAthletePortalContext,
  type AthletePortalContext,
} from "./require-athlete-portal-context";

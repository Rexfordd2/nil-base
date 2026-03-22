/**
 * Canonical types for authenticated users and roles.
 *
 * Rules:
 * - These types must not contain Clerk-specific types — only application-level shapes.
 * - Business modules that need auth context should import from @/lib/auth, not @clerk/nextjs.
 * - Clerk IDs are retained on AuthUser for the adapter boundary only.
 */

export type OrgRole = "OWNER" | "ADVISOR" | "REVIEWER" | "VIEWER" | "ATHLETE";

/** Internal user resolved from a Clerk session. */
export interface AuthUser {
  /** Internal NIL Base user ID (UUID from the users table). */
  userId: string;
  /** Clerk user ID — available here for the auth adapter boundary only. */
  clerkUserId: string;
  /** Primary email address. */
  email: string;
  /** Display name. */
  name: string;
  /**
   * The org ID the user explicitly selected as active.
   * Null means the user has not chosen an active org yet (forces selection screen).
   * Never inferred silently — always set by explicit user action.
   */
  activeOrganizationId: string | null;
}

/**
 * OrgContext — carries the internal org ID and the current user's resolved role.
 * Used for backward compatibility with requireOrgAccess(); prefer ResolvedOrgContext
 * for new code.
 */
export interface OrgContext {
  /** Internal NIL Base org ID (UUID). */
  orgId: string;
  /** Clerk org ID — available here for the adapter boundary only. */
  clerkOrgId: string;
  /** Resolved role of the current user in this org. */
  role: OrgRole;
}

/**
 * ResolvedAuthContext — returned by requireAuthenticatedContext().
 *
 * Contains the internal User resolved from the active Clerk session.
 * Use this when you only need authentication proof, not org-membership context.
 */
export interface ResolvedAuthContext {
  user: AuthUser;
}

/**
 * ResolvedOrgContext — returned by requireOrgMembership() and requireOrgAccess().
 *
 * Contains the authenticated user, the active org ID, and the user's role in that org.
 * This is the primary context object passed into org-scoped service functions.
 *
 * Usage:
 *   const ctx = await requireOrgMembership(orgId);
 *   assertPermission(ctx.role, "deal:create");
 *   await createAuditEvent({ orgId: ctx.orgId, actorUserId: ctx.user.userId, ... });
 */
export interface ResolvedOrgContext {
  user: AuthUser;
  orgId: string;
  role: OrgRole;
}

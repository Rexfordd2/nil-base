/**
 * requireAuthenticatedContext — enforces that a valid authenticated user context exists.
 *
 * Call at the top of any server action or route handler that requires authentication
 * but does not yet need org-membership context. For org-scoped operations, call
 * requireOrgMembership() instead, which includes authentication enforcement.
 *
 * Throws UnauthenticatedError when:
 * - There is no active Clerk session.
 * - The Clerk user has no linked internal User record (webhook sync may be pending).
 */
import { getCurrentUser } from "./get-current-user";
import { UnauthenticatedError } from "@/lib/errors";
import type { ResolvedAuthContext } from "./types";

export async function requireAuthenticatedContext(): Promise<ResolvedAuthContext> {
  const user = await getCurrentUser();

  if (!user) {
    throw new UnauthenticatedError(
      "Authentication required. No authenticated user found in this session.",
    );
  }

  return { user };
}

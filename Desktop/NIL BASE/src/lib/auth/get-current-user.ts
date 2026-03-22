/**
 * getCurrentUser — resolves the currently authenticated user from the Clerk session.
 *
 * Returns null when:
 * - There is no active Clerk session (user is not signed in).
 * - The Clerk user has no linked internal User record (sync not yet completed).
 *
 * Callers that require authentication should use requireAuthenticatedContext() instead,
 * which throws UnauthenticatedError instead of returning null.
 */
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/database";
import type { AuthUser } from "./types";

export async function getCurrentUser(): Promise<AuthUser | null> {
  const { userId: clerkUserId } = await auth();

  if (!clerkUserId) {
    return null;
  }

  const user = await db.user.findUnique({
    where: { clerkUserId },
    select: {
      id: true,
      clerkUserId: true,
      email: true,
      name: true,
      activeOrganizationId: true,
    },
  });

  if (!user) {
    return null;
  }

  return {
    userId: user.id,
    clerkUserId: user.clerkUserId,
    email: user.email,
    name: user.name,
    activeOrganizationId: user.activeOrganizationId,
  };
}

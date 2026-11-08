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
import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "@/lib/database";
import type { AuthUser } from "./types";
import { upsertUserFromClerk } from "@/modules/users-and-membership";
import { reconcileInvitedMemberships } from "./reconcile-clerk-memberships";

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
    // Local/dev fallback: if webhook sync has not run yet, hydrate
    // a minimal internal user record from Clerk to unblock onboarding.
    const clerkUser = await currentUser();

    if (!clerkUser) {
      return null;
    }

    const primaryEmail = clerkUser.emailAddresses.find(
      (email) => email.id === clerkUser.primaryEmailAddressId,
    )?.emailAddress;

    if (!primaryEmail) {
      return null;
    }

    const hydrated = await upsertUserFromClerk({
      clerkUserId,
      email: primaryEmail,
      name: [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" "),
      mfaEnabled: false,
    });

    await reconcileInvitedMemberships({
      clerkUserId: hydrated.clerkUserId,
      email: hydrated.email,
    });

    return {
      userId: hydrated.id,
      clerkUserId: hydrated.clerkUserId,
      email: hydrated.email,
      name: hydrated.name,
      activeOrganizationId: hydrated.activeOrganizationId,
    };
  }

  await reconcileInvitedMemberships({
    clerkUserId: user.clerkUserId,
    email: user.email,
  });

  return {
    userId: user.id,
    clerkUserId: user.clerkUserId,
    email: user.email,
    name: user.name,
    activeOrganizationId: user.activeOrganizationId,
  };
}

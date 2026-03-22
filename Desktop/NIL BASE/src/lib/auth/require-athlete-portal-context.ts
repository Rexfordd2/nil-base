/**
 * requireAthletePortalContext — resolves and validates an athlete portal session.
 *
 * Use this at the top of EVERY portal service function that accesses athlete data.
 * It is NOT a replacement for requireOrgMembership — athlete portal users live
 * outside the standard operator org-role hierarchy.
 *
 * Throws:
 * - UnauthenticatedError if the user is not signed in.
 * - ForbiddenError if the user is not linked to any Athlete record in the org.
 * - ForbiddenError if the athlete record does not belong to the requested orgId.
 * - ForbiddenError if a dealId is supplied and the deal's athleteId does not match
 *   the resolved athlete (prevents cross-athlete deal access).
 *
 * Returns the resolved user, org context, and the linked athlete record.
 */
import { getCurrentUser } from "./get-current-user";
import { UnauthenticatedError, ForbiddenError } from "@/lib/errors";
import { db } from "@/lib/database";

export interface AthletePortalContext {
  userId: string;
  orgId: string;
  athleteId: string;
  athleteFirstName: string;
  athleteLastName: string;
}

export async function requireAthletePortalContext(
  orgId: string,
  /** If provided, the resolved athleteId must match the deal's athleteId. */
  dealId?: string,
): Promise<AthletePortalContext> {
  if (!orgId) {
    throw new ForbiddenError("No organization context provided.");
  }

  const user = await getCurrentUser();
  if (!user) {
    throw new UnauthenticatedError("Authentication required.");
  }

  const athlete = await db.athlete.findFirst({
    where: {
      organizationId: orgId,
      portalUserId: user.userId,
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      organizationId: true,
    },
  });

  if (!athlete) {
    throw new ForbiddenError(
      "Your account is not linked to an athlete record in this organization.",
    );
  }

  // If a dealId was provided, verify this athlete actually owns the deal.
  if (dealId) {
    const deal = await db.deal.findFirst({
      where: {
        id: dealId,
        organizationId: orgId,
        athleteId: athlete.id,
      },
      select: { id: true },
    });

    if (!deal) {
      throw new ForbiddenError("You do not have access to this deal.");
    }
  }

  return {
    userId: user.userId,
    orgId,
    athleteId: athlete.id,
    athleteFirstName: athlete.firstName,
    athleteLastName: athlete.lastName,
  };
}

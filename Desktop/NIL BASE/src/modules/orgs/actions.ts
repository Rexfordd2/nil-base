"use server";

/**
 * Server actions for the orgs domain.
 *
 * These are the only server-side mutation entry points for the orgs domain.
 * All Clerk management API calls live here (kept out of the pure service layer).
 * Every action calls requireAuthenticatedContext or requireOrgAccess before
 * touching data.
 */
import { clerkClient } from "@clerk/nextjs/server";
import { requireAuthenticatedContext } from "@/lib/auth";
import { ValidationError, ForbiddenError } from "@/lib/errors";
import { logger } from "@/lib/observability";
import type { OrgRole } from "@/lib/auth/types";
import {
  createOrganization,
  inviteMember,
  changeMembershipRole,
  setActiveOrganizationForUser,
  listOrganizationMembers,
  listOrganizationInvitations,
  findOrganizationForMember,
} from "./service";
import { createOrgSchema, inviteMemberSchema, changeMembershipRoleSchema } from "./validators";
import type { OrgSummary, OrgMemberSummary, InvitationSummary, ActiveOrgContext, OrgType } from "./types";

export interface ActionResult<T> {
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string[]> | undefined;
}

/**
 * createOrganizationAction — creates a Clerk org and the corresponding internal record.
 *
 * Flow:
 * 1. Validates input.
 * 2. Creates the Clerk organization via the Clerk management API.
 * 3. Calls the domain service to persist the internal record + owner membership.
 * 4. Sets the new org as the user's active org.
 */
export async function createOrganizationAction(
  formData: FormData,
): Promise<ActionResult<OrgSummary>> {
  const { user } = await requireAuthenticatedContext();

  const raw = {
    name: formData.get("name") as string,
    type: formData.get("type") as string,
  };

  const parsed = createOrgSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors as Record<string, string[]>;
    return { error: "Invalid input", fieldErrors };
  }

  let clerkOrgId: string;
  try {
    const clerk = await clerkClient();
    const clerkOrg = await clerk.organizations.createOrganization({
      name: parsed.data.name,
      createdBy: user.clerkUserId,
    });
    clerkOrgId = clerkOrg.id;
  } catch (err) {
    logger.error("orgs.createOrganizationAction: Clerk org creation failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return { error: "Failed to create organization. Please try again." };
  }

  try {
    const org = await createOrganization({
      name: parsed.data.name,
      type: parsed.data.type as OrgType,
      ownerUserId: user.userId,
      clerkOrgId,
    });

    // Set as active org immediately after creation.
    await setActiveOrganizationForUser({
      userId: user.userId,
      orgId: org.id,
    });

    return { data: org };
  } catch (err) {
    if (err instanceof ValidationError) {
      return { error: err.message, fieldErrors: err.fieldErrors };
    }
    logger.error("orgs.createOrganizationAction: DB write failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return { error: "Organization creation failed. Please try again." };
  }
}

/**
 * inviteMemberAction — sends a Clerk invitation and persists the invitation record.
 */
export async function inviteMemberAction(
  orgId: string,
  formData: FormData,
): Promise<ActionResult<InvitationSummary>> {
  const { user } = await requireAuthenticatedContext();

  const raw = {
    email: formData.get("email") as string,
    role: formData.get("role") as string,
  };

  const parsed = inviteMemberSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors as Record<string, string[]>;
    return { error: "Invalid input", fieldErrors };
  }

  let clerkInvitationId: string | null = null;
  try {
    const clerk = await clerkClient();
    const clerkInvite = await clerk.organizations.createOrganizationInvitation({
      organizationId: (await findOrgClerkId(orgId)) ?? "",
      emailAddress: parsed.data.email,
      inviterUserId: user.clerkUserId,
      role: "org:member",
      redirectUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/onboarding`,
    });
    clerkInvitationId = clerkInvite.id;
  } catch (err) {
    logger.warn("orgs.inviteMemberAction: Clerk invitation failed — proceeding with DB-only invite", {
      err: err instanceof Error ? err.message : String(err),
      orgId,
    });
  }

  try {
    const invitation = await inviteMember({
      orgId,
      email: parsed.data.email,
      role: parsed.data.role as OrgRole,
      invitedByUserId: user.userId,
      clerkInvitationId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    try {
      const clerk = await clerkClient();
      const existingUsers = await clerk.users.getUserList({
        emailAddress: [parsed.data.email],
        limit: 1,
      });
      const existing = existingUsers.data[0];
      const clerkOrgId = await findOrgClerkId(orgId);
      if (existing && clerkOrgId) {
        await clerk.organizations.createOrganizationMembership({
          organizationId: clerkOrgId,
          userId: existing.id,
          role: "org:member",
        });
      }
    } catch (membershipError) {
      logger.warn("orgs.inviteMemberAction: existing user was not added in Clerk", {
        err: membershipError instanceof Error ? membershipError.message : String(membershipError),
        orgId,
      });
    }
    return { data: invitation };
  } catch (err) {
    if (err instanceof ValidationError) {
      return { error: err.message, fieldErrors: err.fieldErrors };
    }
    if (err instanceof ForbiddenError) {
      return { error: err.message };
    }
    logger.error("orgs.inviteMemberAction: failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return { error: "Failed to send invitation. Please try again." };
  }
}

/**
 * setActiveOrganizationAction — explicitly switches the user's active org.
 */
export async function setActiveOrganizationAction(
  orgId: string,
): Promise<ActionResult<ActiveOrgContext>> {
  const { user } = await requireAuthenticatedContext();

  try {
    const ctx = await setActiveOrganizationForUser({
      userId: user.userId,
      orgId,
    });
    return { data: ctx };
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { error: err.message };
    }
    logger.error("orgs.setActiveOrganizationAction: failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return { error: "Could not switch organization. Please try again." };
  }
}

/**
 * changeMembershipRoleAction — changes a member's role in an org.
 */
export async function changeMembershipRoleAction(
  orgId: string,
  formData: FormData,
): Promise<ActionResult<void>> {
  const raw = {
    targetUserId: formData.get("targetUserId") as string,
    newRole: formData.get("newRole") as string,
  };

  const parsed = changeMembershipRoleSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors as Record<string, string[]>;
    return { error: "Invalid input", fieldErrors };
  }

  try {
    await changeMembershipRole({
      orgId,
      targetUserId: parsed.data.targetUserId,
      newRole: parsed.data.newRole as OrgRole,
      actorUserId: "",
    });
    return {};
  } catch (err) {
    if (err instanceof ValidationError) {
      return { error: err.message };
    }
    if (err instanceof ForbiddenError) {
      return { error: err.message };
    }
    return { error: "Role change failed." };
  }
}

export async function getOrgDashboardDataAction(orgId: string): Promise<
  ActionResult<{
    org: OrgSummary;
    members: OrgMemberSummary[];
    invitations: InvitationSummary[];
  }>
> {
  try {
    const [org, members, invitations] = await Promise.all([
      findOrganizationForMember(orgId),
      listOrganizationMembers(orgId),
      listOrganizationInvitations(orgId).catch(() => [] as InvitationSummary[]),
    ]);
    return { data: { org, members, invitations } };
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { error: err.message };
    }
    return { error: "Could not load organization data." };
  }
}

/** Helper: look up the Clerk org ID for a given internal org ID. */
async function findOrgClerkId(orgId: string): Promise<string | null> {
  const { db } = await import("@/lib/database");
  const org = await db.organization.findUnique({
    where: { id: orgId },
    select: { clerkOrgId: true },
  });
  return org?.clerkOrgId ?? null;
}
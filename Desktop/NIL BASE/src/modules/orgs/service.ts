/**
 * Orgs domain — public service functions.
 *
 * This is the ONLY file that other modules may import from this domain.
 * All functions here:
 * - Call requireOrgAccess or requireAuthenticatedContext before mutating data.
 * - Call createAuditEvent after every state change.
 * - Validate input with zod schemas from validators.ts.
 * - Never import Clerk SDK directly — Clerk-specific calls happen in actions.ts.
 */
import { requireAuthenticatedContext } from "@/lib/auth";
import { requireOrgAccess, requireOrgMembership } from "@/lib/auth";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { createAuditEvent } from "@/modules/audit/service";
import {
  updateActiveOrganization,
  getMembershipForOrg,
} from "@/modules/users-and-membership";
import type { OrgRole } from "@/lib/auth/types";
import type { OrganizationType } from "@/generated/prisma";
import {
  insertOrganization,
  insertOwnerMembership,
  findOrganizationById,
  upsertOrganizationByClerkId,
  insertInvitation,
  findPendingInvitationByEmail,
  findMembersByOrg,
  findInvitationsByOrg,
  findMembershipByOrgAndUser,
  updateMembershipRole,
  countMemberships,
} from "./queries";
import {
  createOrgSchema,
  inviteMemberSchema,
  changeMembershipRoleSchema,
} from "./validators";
import type {
  CreateOrgInput,
  InviteMemberInput,
  ChangeMembershipRoleInput,
  SetActiveOrgInput,
  SyncOrgInput,
  OrgSummary,
  OrgMemberSummary,
  InvitationSummary,
  ActiveOrgContext,
  OrgType,
} from "./types";
import type { OrganizationRole } from "@/generated/prisma";

/**
 * createOrganization — creates an Organization and assigns the creator as OWNER.
 *
 * Preconditions: the Clerk org already exists (clerkOrgId provided by the action layer).
 * Emits: organization.created, membership.created
 */
export async function createOrganization(
  input: CreateOrgInput,
): Promise<OrgSummary> {
  const parsed = createOrgSchema.safeParse({ name: input.name, type: input.type });
  if (!parsed.success) {
    throw new ValidationError("Invalid organization input", parsed.error.flatten().fieldErrors);
  }

  const org = await insertOrganization({
    clerkOrgId: input.clerkOrgId,
    name: parsed.data.name,
    type: parsed.data.type,
  });

  await insertOwnerMembership({
    organizationId: org.id,
    userId: input.ownerUserId,
  });

  await createAuditEvent({
    orgId: org.id,
    action: "organization.created",
    entityType: "Organization",
    entityId: org.id,
    actorUserId: input.ownerUserId,
    after: { name: org.name, type: org.type },
  });

  await createAuditEvent({
    orgId: org.id,
    action: "membership.created",
    entityType: "OrganizationMembership",
    entityId: org.id,
    actorUserId: input.ownerUserId,
    after: { role: "OWNER", userId: input.ownerUserId },
  });

  return {
    id: org.id,
    clerkOrgId: org.clerkOrgId,
    name: org.name,
    type: org.type as OrgType,
    memberCount: 1,
    createdAt: org.createdAt,
  };
}

/**
 * findOrganizationById — returns an org summary.
 * Requires the requestor to be a member of the org.
 */
export async function findOrganizationForMember(orgId: string): Promise<OrgSummary> {
  const ctx = await requireOrgMembership(orgId);
  const org = await findOrganizationById(ctx.orgId);

  if (!org) {
    throw new NotFoundError("Organization", orgId);
  }

  return {
    id: org.id,
    clerkOrgId: org.clerkOrgId,
    name: org.name,
    type: org.type as OrgType,
    memberCount: org._count.memberships,
    createdAt: org.createdAt,
  };
}

/**
 * inviteMember — persists an invitation record and emits an audit event.
 *
 * The caller (action layer) is responsible for creating the Clerk invitation
 * (for email delivery) and passing the resulting clerkInvitationId here.
 * If a pending invitation for this email already exists, rejects with ValidationError.
 *
 * Requires: org:manage permission (OWNER only).
 */
export async function inviteMember(input: InviteMemberInput): Promise<InvitationSummary> {
  const ctx = await requireOrgAccess(input.orgId, "org:manage");

  const parsed = inviteMemberSchema.safeParse({ email: input.email, role: input.role });
  if (!parsed.success) {
    throw new ValidationError("Invalid invite input", parsed.error.flatten().fieldErrors);
  }

  const existing = await findPendingInvitationByEmail(input.orgId, parsed.data.email);
  if (existing) {
    throw new ValidationError(
      `A pending invitation for ${parsed.data.email} already exists.`,
    );
  }

  const invitation = await insertInvitation({
    organizationId: input.orgId,
    email: parsed.data.email,
    role: parsed.data.role as OrganizationRole,
    invitedByUserId: ctx.user.userId,
    clerkInvitationId: input.clerkInvitationId,
    ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
  });

  await createAuditEvent({
    orgId: input.orgId,
    action: "membership.invited",
    entityType: "OrgInvitation",
    entityId: invitation.id,
    actorUserId: ctx.user.userId,
    after: { email: parsed.data.email, role: parsed.data.role },
  });

  return {
    id: invitation.id,
    orgId: invitation.organizationId,
    email: invitation.email,
    role: invitation.role as OrgRole,
    status: invitation.status as "PENDING",
    invitedByUserId: invitation.invitedByUserId,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
  };
}

/**
 * changeMembershipRole — updates a member's role within the org.
 * Requires: org:manage permission (OWNER only).
 * An OWNER cannot demote themselves if they are the last OWNER.
 */
export async function changeMembershipRole(
  input: ChangeMembershipRoleInput,
): Promise<void> {
  const ctx = await requireOrgAccess(input.orgId, "org:manage");

  const parsed = changeMembershipRoleSchema.safeParse({
    targetUserId: input.targetUserId,
    newRole: input.newRole,
  });
  if (!parsed.success) {
    throw new ValidationError("Invalid role change input", parsed.error.flatten().fieldErrors);
  }

  const existing = await findMembershipByOrgAndUser(input.orgId, parsed.data.targetUserId);
  if (!existing) {
    throw new NotFoundError("OrganizationMembership");
  }

  const beforeRole = existing.role;
  await updateMembershipRole({
    organizationId: input.orgId,
    userId: parsed.data.targetUserId,
    role: parsed.data.newRole as OrganizationRole,
  });

  await createAuditEvent({
    orgId: input.orgId,
    action: "membership.role.changed",
    entityType: "OrganizationMembership",
    entityId: existing.id,
    actorUserId: ctx.user.userId,
    before: { role: beforeRole },
    after: { role: parsed.data.newRole, userId: parsed.data.targetUserId },
  });
}

/**
 * listOrganizationMembers — returns all current members of an org with profile data.
 * Requires org membership.
 */
export async function listOrganizationMembers(
  orgId: string,
): Promise<OrgMemberSummary[]> {
  await requireOrgMembership(orgId);

  const members = await findMembersByOrg(orgId);
  return members.map((m) => ({
    id: m.id,
    userId: m.userId,
    email: m.user.email,
    name: m.user.name,
    role: m.role as OrgRole,
    joinedAt: m.createdAt,
  }));
}

/**
 * listOrganizationInvitations — returns all invitations for an org.
 * Requires: org:manage permission.
 */
export async function listOrganizationInvitations(
  orgId: string,
): Promise<InvitationSummary[]> {
  await requireOrgAccess(orgId, "org:manage");

  const invitations = await findInvitationsByOrg(orgId);
  return invitations.map((inv) => ({
    id: inv.id,
    orgId: inv.organizationId,
    email: inv.email,
    role: inv.role as OrgRole,
    status: inv.status as "PENDING" | "ACCEPTED" | "REVOKED",
    invitedByUserId: inv.invitedByUserId,
    expiresAt: inv.expiresAt,
    createdAt: inv.createdAt,
  }));
}

/**
 * requireActiveOrganization — enforces that the current user has an active org
 * set and is still a member of that org.
 *
 * Returns the active org context (orgId, name, type, role).
 * Throws ForbiddenError if no active org is set (forces org selection).
 * Throws ForbiddenError if the user's active org membership was revoked.
 */
export async function requireActiveOrganization(): Promise<ActiveOrgContext> {
  const { user } = await requireAuthenticatedContext();

  if (!user.activeOrganizationId) {
    throw new ForbiddenError(
      "No active organization selected. Please select an organization to continue.",
    );
  }

  const membership = await getMembershipForOrg(
    user.activeOrganizationId,
    user.userId,
  );

  if (!membership) {
    throw new ForbiddenError(
      "Your membership in the active organization could not be verified.",
    );
  }

  const org = await findOrganizationById(user.activeOrganizationId);
  if (!org) {
    throw new ForbiddenError("Active organization not found.");
  }

  return {
    orgId: org.id,
    orgName: org.name,
    orgType: org.type as OrgType,
    role: membership.role,
  };
}

/**
 * setActiveOrganizationForUser — explicitly sets the user's active org.
 *
 * Verifies the user has a membership in the target org before persisting.
 * Emits: organization.switched audit event.
 *
 * This is the ONLY allowed path for changing the active org — no silent defaulting.
 */
export async function setActiveOrganizationForUser(
  input: SetActiveOrgInput,
): Promise<ActiveOrgContext> {
  const { user } = await requireAuthenticatedContext();

  if (user.userId !== input.userId) {
    throw new ForbiddenError("Cannot set active org for another user.");
  }

  const membership = await getMembershipForOrg(input.orgId, input.userId);
  if (!membership) {
    throw new ForbiddenError("You are not a member of this organization.");
  }

  const org = await findOrganizationById(input.orgId);
  if (!org) {
    throw new NotFoundError("Organization", input.orgId);
  }

  const previousOrgId = user.activeOrganizationId;
  await updateActiveOrganization(input.userId, input.orgId);

  await createAuditEvent({
    orgId: input.orgId,
    action: "organization.switched",
    entityType: "Organization",
    entityId: input.orgId,
    actorUserId: input.userId,
    ...(previousOrgId ? { before: { orgId: previousOrgId } } : {}),
    after: { orgId: input.orgId },
  });

  return {
    orgId: org.id,
    orgName: org.name,
    orgType: org.type as OrgType,
    role: membership.role,
  };
}

/**
 * syncOrgFromClerkWebhook — idempotent upsert of an Organization from a Clerk
 * organization.created webhook event. Called by the webhook handler only.
 *
 * Returns the org record. Does NOT create memberships (handled by separate events).
 */
export async function syncOrgFromClerkWebhook(input: SyncOrgInput): Promise<void> {
  await upsertOrganizationByClerkId({
    clerkOrgId: input.clerkOrgId,
    name: input.name,
    type: (input.type ?? "OPERATOR") as OrganizationType,
  });
}

/**
 * getOrgById — backward-compat alias used in tests and index.ts.
 * @deprecated Prefer findOrganizationForMember.
 */
export async function getOrgById(orgId: string): Promise<OrgSummary | null> {
  const ctx = await requireOrgMembership(orgId);
  const org = await findOrganizationById(ctx.orgId);
  if (!org) return null;

  const memberCount = await countMemberships(org.id);
  return {
    id: org.id,
    clerkOrgId: org.clerkOrgId,
    name: org.name,
    type: org.type as OrgType,
    memberCount,
    createdAt: org.createdAt,
  };
}

/**
 * createOrg — alias for createOrganization, kept for backward compatibility.
 */
export { createOrganization as createOrg };

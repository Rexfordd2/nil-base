/**
 * users-and-membership — public service functions.
 * Called by the auth adapter (src/lib/auth) and by the Clerk webhook handler.
 *
 * Rules:
 * - No Clerk SDK imports here. Clerk types arrive as plain inputs from the webhook adapter.
 * - All upserts are idempotent: safe to call multiple times with the same payload.
 * - Audit events are emitted by the caller (orgs domain) where org context is known.
 *   This module emits no audit events because it can run before an org record exists.
 */
import type {
  UpsertUserFromClerkInput,
  UserRecord,
  OrgMembershipRecord,
  SyncMembershipInput,
  RemoveMembershipInput,
} from "./types";
import type { OrgRole } from "@/lib/auth/types";
import {
  findUserByClerkId,
  findUserByEmail,
  findUserById,
  upsertUser,
  findMembershipByOrgAndUser,
  findMembershipsByUserId,
  upsertMembership,
  deleteMembership,
  deleteMembershipsByUserId,
  setUserActiveOrg,
  findOrgByClerkOrgId,
  findPendingInvitationByOrgAndEmail,
  markInvitationAccepted,
  findMembershipsWithClerkUserForOrg,
} from "./queries";

export async function upsertUserFromClerk(
  input: UpsertUserFromClerkInput,
): Promise<UserRecord> {
  const user = await upsertUser({
    clerkUserId: input.clerkUserId,
    email: input.email,
    name: input.name,
    mfaEnabled: input.mfaEnabled,
  });

  return {
    id: user.id,
    clerkUserId: user.clerkUserId,
    email: user.email,
    name: user.name,
    mfaEnabled: user.mfaEnabled,
    activeOrganizationId: user.activeOrganizationId,
    createdAt: user.createdAt,
  };
}

export async function getMembershipForOrg(
  orgId: string,
  userId: string,
): Promise<OrgMembershipRecord | null> {
  const membership = await findMembershipByOrgAndUser(orgId, userId);
  if (!membership) return null;

  return {
    id: membership.id,
    orgId: membership.organizationId,
    userId: membership.userId,
    role: membership.role as OrgRole,
    createdAt: membership.createdAt,
  };
}

export async function setMemberRole(
  orgId: string,
  userId: string,
  role: OrgRole,
): Promise<void> {
  await upsertMembership({ organizationId: orgId, userId, role });
}

/**
 * resolveUserByClerkId — looks up the internal User record for a given Clerk user ID.
 * Returns null if no linked internal record exists.
 */
export async function resolveUserByClerkId(
  clerkUserId: string,
): Promise<UserRecord | null> {
  const user = await findUserByClerkId(clerkUserId);
  if (!user) return null;

  return {
    id: user.id,
    clerkUserId: user.clerkUserId,
    email: user.email,
    name: user.name,
    mfaEnabled: user.mfaEnabled,
    activeOrganizationId: user.activeOrganizationId,
    createdAt: user.createdAt,
  };
}

export async function resolveUserByEmail(email: string) {
  return findUserByEmail(email.trim());
}

export async function resolveUserById(
  userId: string,
): Promise<UserRecord | null> {
  const user = await findUserById(userId);
  if (!user) return null;

  return {
    id: user.id,
    clerkUserId: user.clerkUserId,
    email: user.email,
    name: user.name,
    mfaEnabled: user.mfaEnabled,
    activeOrganizationId: user.activeOrganizationId,
    createdAt: user.createdAt,
  };
}

/**
 * listMembershipsForUser — returns all org memberships for a user with org metadata.
 * Used to populate the org-selector and to determine onboarding routing state.
 */
export async function listMembershipsForUser(userId: string): Promise<
  Array<{
    id: string;
    orgId: string;
    orgName: string;
    orgType: string;
    role: OrgRole;
    createdAt: Date;
  }>
> {
  const memberships = await findMembershipsByUserId(userId);
  return memberships.map((m) => ({
    id: m.id,
    orgId: m.organizationId,
    orgName: m.organization.name,
    orgType: m.organization.type,
    role: m.role as OrgRole,
    createdAt: m.createdAt,
  }));
}

/**
 * updateActiveOrganization — persists the user's explicit active-org choice.
 * Does NOT validate membership — callers must verify membership before calling.
 */
export async function updateActiveOrganization(
  userId: string,
  orgId: string | null,
): Promise<void> {
  await setUserActiveOrg(userId, orgId);
}

/**
 * syncMembershipFromClerkWebhook — idempotent upsert of a membership record
 * from a Clerk organizationMembership.created/updated event.
 *
 * Role reconciliation: Clerk always sends "org:member" for invited users
 * (because inviteMemberAction sends that generic role to Clerk). The actual
 * intended role lives in the local OrgInvitation record. When a pending
 * invitation for this org+email exists, we apply its role and mark it accepted
 * so the member lands with least-privilege as intended by the org owner.
 *
 * Returns the upserted membership, or null if the referenced org or user
 * does not yet exist in the local DB (webhook may arrive before user.created).
 */
export async function syncMembershipFromClerkWebhook(
  input: SyncMembershipInput,
): Promise<OrgMembershipRecord | null> {
  const org = await findOrgByClerkOrgId(input.clerkOrgId);
  if (!org) return null;

  const user = await findUserByClerkId(input.clerkUserId);
  if (!user) return null;

  // Try to find the pending invitation for this user so we can apply the
  // operator's intended role rather than the Clerk generic "org:member" fallback.
  let resolvedRole: OrgRole = input.role;
  const pendingInvitation = await findPendingInvitationByOrgAndEmail(
    org.id,
    user.email,
  );
  if (pendingInvitation) {
    resolvedRole = pendingInvitation.role as OrgRole;
    await markInvitationAccepted(pendingInvitation.id);
  } else {
    const existing = await findMembershipByOrgAndUser(org.id, user.id);
    if (existing) resolvedRole = existing.role as OrgRole;
  }

  const membership = await upsertMembership({
    organizationId: org.id,
    userId: user.id,
    role: resolvedRole,
  });

  return {
    id: membership.id,
    orgId: membership.organizationId,
    userId: membership.userId,
    role: membership.role as OrgRole,
    createdAt: membership.createdAt,
  };
}

/**
 * removeMembershipFromClerkWebhook — removes a membership record when
 * a Clerk organizationMembership.deleted event is received.
 */
export async function removeMembershipFromClerkWebhook(
  input: RemoveMembershipInput,
): Promise<void> {
  const org = await findOrgByClerkOrgId(input.clerkOrgId);
  if (!org) return;

  const user = await findUserByClerkId(input.clerkUserId);
  if (!user) return;

  await deleteMembership(org.id, user.id);
}

/**
 * deprovisionUserFromClerkWebhook — least-privilege cleanup when Clerk reports
 * user.deleted. We keep the local user record for historical foreign-key
 * references, but remove org access immediately.
 */
export async function deprovisionUserFromClerkWebhook(
  clerkUserId: string,
): Promise<boolean> {
  const user = await findUserByClerkId(clerkUserId);
  if (!user) return false;

  await deleteMembershipsByUserId(user.id);
  await setUserActiveOrg(user.id, null);
  return true;
}

export async function listMembershipsWithClerkUserForOrg(organizationId: string) {
  return findMembershipsWithClerkUserForOrg(organizationId);
}

export async function resolveOrgByClerkOrgId(clerkOrgId: string) {
  return findOrgByClerkOrgId(clerkOrgId);
}

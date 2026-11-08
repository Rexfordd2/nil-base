/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include organizationId in the WHERE clause on org-owned tables.
 */
import { db } from "@/lib/database";
import type { OrganizationRole } from "@prisma/client";

export async function findUserByClerkId(clerkUserId: string) {
  return db.user.findUnique({
    where: { clerkUserId },
    select: {
      id: true,
      clerkUserId: true,
      email: true,
      name: true,
      mfaEnabled: true,
      activeOrganizationId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findUserByEmail(email: string) {
  return db.user.findFirst({
    where: { email },
    select: { id: true, email: true, name: true },
  });
}

export async function findUserById(userId: string) {
  return db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      clerkUserId: true,
      email: true,
      name: true,
      mfaEnabled: true,
      activeOrganizationId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function upsertUser(data: {
  clerkUserId: string;
  email: string;
  name: string;
  mfaEnabled: boolean;
}) {
  return db.user.upsert({
    where: { clerkUserId: data.clerkUserId },
    create: {
      clerkUserId: data.clerkUserId,
      email: data.email,
      name: data.name,
      mfaEnabled: data.mfaEnabled,
    },
    update: {
      email: data.email,
      name: data.name,
      mfaEnabled: data.mfaEnabled,
    },
  });
}

export async function setUserActiveOrg(userId: string, orgId: string | null) {
  return db.user.update({
    where: { id: userId },
    data: { activeOrganizationId: orgId },
  });
}

export async function findMembershipByOrgAndUser(
  organizationId: string,
  userId: string,
) {
  return db.organizationMembership.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId,
      },
    },
    select: {
      id: true,
      organizationId: true,
      userId: true,
      role: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findMembershipsByUserId(userId: string) {
  return db.organizationMembership.findMany({
    where: { userId },
    select: {
      id: true,
      organizationId: true,
      userId: true,
      role: true,
      createdAt: true,
      organization: {
        select: {
          id: true,
          name: true,
          type: true,
          clerkOrgId: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function findMembershipsByOrgId(organizationId: string) {
  return db.organizationMembership.findMany({
    where: { organizationId },
    select: {
      id: true,
      organizationId: true,
      userId: true,
      role: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          email: true,
          name: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function findMembershipsWithClerkUserForOrg(organizationId: string) {
  return db.organizationMembership.findMany({
    where: { organizationId },
    select: {
      id: true,
      userId: true,
      role: true,
      user: { select: { clerkUserId: true } },
    },
  });
}

export async function upsertMembership(data: {
  organizationId: string;
  userId: string;
  role: string;
}) {
  const role = data.role as OrganizationRole;
  return db.organizationMembership.upsert({
    where: {
      organizationId_userId: {
        organizationId: data.organizationId,
        userId: data.userId,
      },
    },
    create: {
      organizationId: data.organizationId,
      userId: data.userId,
      role,
    },
    update: { role },
  });
}

export async function deleteMembership(
  organizationId: string,
  userId: string,
) {
  return db.organizationMembership.deleteMany({
    where: { organizationId, userId },
  });
}

export async function deleteMembershipsByUserId(userId: string) {
  return db.organizationMembership.deleteMany({
    where: { userId },
  });
}

export async function findOrgByClerkOrgId(clerkOrgId: string) {
  return db.organization.findUnique({
    where: { clerkOrgId },
    select: { id: true, clerkOrgId: true, name: true, type: true },
  });
}

export async function findPendingInvitationByClerkId(
  clerkInvitationId: string,
) {
  return db.orgInvitation.findUnique({
    where: { clerkInvitationId },
    select: {
      id: true,
      organizationId: true,
      email: true,
      role: true,
      status: true,
    },
  });
}

/**
 * findPendingInvitationByOrgAndEmail — looks up a pending invitation by org +
 * email so the webhook sync path can apply the operator's intended role rather
 * than the generic Clerk "org:member" default.
 */
export async function findPendingInvitationByOrgAndEmail(
  organizationId: string,
  email: string,
) {
  return db.orgInvitation.findFirst({
    where: { organizationId, email, status: "PENDING" },
    select: {
      id: true,
      organizationId: true,
      email: true,
      role: true,
      status: true,
    },
  });
}

export async function markInvitationAccepted(invitationId: string) {
  return db.orgInvitation.update({
    where: { id: invitationId },
    data: { status: "ACCEPTED" },
  });
}

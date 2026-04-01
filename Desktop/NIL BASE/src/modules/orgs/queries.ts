/**
 * Prisma queries for the orgs domain.
 * PRIVATE — do not import from outside this module.
 *
 * Every query against an org-owned table MUST include organizationId in the WHERE clause.
 */
import { db } from "@/lib/database";
import type { OrganizationRole, OrganizationType } from "@prisma/client";

export async function insertOrganization(data: {
  clerkOrgId: string;
  name: string;
  type: OrganizationType;
}) {
  return db.organization.create({
    data: {
      clerkOrgId: data.clerkOrgId,
      name: data.name,
      type: data.type,
    },
  });
}

export async function findOrganizationById(orgId: string) {
  return db.organization.findUnique({
    where: { id: orgId },
    select: {
      id: true,
      clerkOrgId: true,
      name: true,
      type: true,
      createdAt: true,
      _count: { select: { memberships: true } },
    },
  });
}

export async function findOrganizationByClerkId(clerkOrgId: string) {
  return db.organization.findUnique({
    where: { clerkOrgId },
    select: {
      id: true,
      clerkOrgId: true,
      name: true,
      type: true,
      createdAt: true,
    },
  });
}

export async function upsertOrganizationByClerkId(data: {
  clerkOrgId: string;
  name: string;
  type: OrganizationType;
}) {
  return db.organization.upsert({
    where: { clerkOrgId: data.clerkOrgId },
    create: {
      clerkOrgId: data.clerkOrgId,
      name: data.name,
      type: data.type,
    },
    update: {
      name: data.name,
    },
  });
}

export async function insertOwnerMembership(data: {
  organizationId: string;
  userId: string;
}) {
  return db.organizationMembership.create({
    data: {
      organizationId: data.organizationId,
      userId: data.userId,
      role: "OWNER",
    },
  });
}

export async function updateMembershipRole(data: {
  organizationId: string;
  userId: string;
  role: OrganizationRole;
}) {
  return db.organizationMembership.update({
    where: {
      organizationId_userId: {
        organizationId: data.organizationId,
        userId: data.userId,
      },
    },
    data: { role: data.role },
  });
}

export async function findMembershipByOrgAndUser(
  organizationId: string,
  userId: string,
) {
  return db.organizationMembership.findUnique({
    where: {
      organizationId_userId: { organizationId, userId },
    },
    select: {
      id: true,
      organizationId: true,
      userId: true,
      role: true,
      createdAt: true,
    },
  });
}

export async function findMembersByOrg(organizationId: string) {
  return db.organizationMembership.findMany({
    where: { organizationId },
    select: {
      id: true,
      userId: true,
      role: true,
      createdAt: true,
      user: { select: { id: true, email: true, name: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function insertInvitation(data: {
  organizationId: string;
  email: string;
  role: OrganizationRole;
  invitedByUserId: string;
  clerkInvitationId: string | null;
  expiresAt?: Date;
}) {
  return db.orgInvitation.create({
    data: {
      organizationId: data.organizationId,
      email: data.email,
      role: data.role,
      invitedByUserId: data.invitedByUserId,
      ...(data.clerkInvitationId !== null
        ? { clerkInvitationId: data.clerkInvitationId }
        : {}),
      ...(data.expiresAt !== undefined ? { expiresAt: data.expiresAt } : {}),
      status: "PENDING",
    },
  });
}

export async function findPendingInvitationByEmail(
  organizationId: string,
  email: string,
) {
  return db.orgInvitation.findFirst({
    where: { organizationId, email, status: "PENDING" },
    select: { id: true, email: true, role: true, status: true },
  });
}

export async function findInvitationsByOrg(organizationId: string) {
  return db.orgInvitation.findMany({
    where: { organizationId },
    select: {
      id: true,
      organizationId: true,
      email: true,
      role: true,
      status: true,
      invitedByUserId: true,
      expiresAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function countMemberships(organizationId: string) {
  return db.organizationMembership.count({ where: { organizationId } });
}

// ─── Org Config queries ────────────────────────────────────────────────────

export async function findOrgConfig(organizationId: string) {
  return db.orgConfig.findUnique({
    where: { organizationId },
    select: {
      id: true,
      organizationId: true,
      reviewRulesJson: true,
      issueTypesCatalogJson: true,
      workflowTemplateJson: true,
      updatedAt: true,
    },
  });
}

export async function upsertOrgConfig(
  organizationId: string,
  data: {
    reviewRulesJson?: Record<string, unknown> | null;
    issueTypesCatalogJson?: unknown[] | null;
    workflowTemplateJson?: Record<string, unknown> | null;
  },
) {
  return db.orgConfig.upsert({
    where: { organizationId },
    create: {
      organizationId,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(data.reviewRulesJson !== undefined ? { reviewRulesJson: data.reviewRulesJson as any } : {}),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(data.issueTypesCatalogJson !== undefined ? { issueTypesCatalogJson: data.issueTypesCatalogJson as any } : {}),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(data.workflowTemplateJson !== undefined ? { workflowTemplateJson: data.workflowTemplateJson as any } : {}),
    },
    update: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(data.reviewRulesJson !== undefined ? { reviewRulesJson: data.reviewRulesJson as any } : {}),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(data.issueTypesCatalogJson !== undefined ? { issueTypesCatalogJson: data.issueTypesCatalogJson as any } : {}),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(data.workflowTemplateJson !== undefined ? { workflowTemplateJson: data.workflowTemplateJson as any } : {}),
    },
    select: {
      id: true,
      organizationId: true,
      reviewRulesJson: true,
      issueTypesCatalogJson: true,
      workflowTemplateJson: true,
      updatedAt: true,
    },
  });
}

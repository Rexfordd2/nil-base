import { db } from "@/lib/database";
import { resolveOrgByClerkOrgId } from "@/modules/users-and-membership";

export const MEMBERSHIP_REVOCATION_SOURCES = {
  WEBHOOK: "WEBHOOK",
  RECONCILE: "RECONCILE",
} as const;

export async function recordMembershipRevocation(input: {
  clerkOrgId: string;
  clerkUserId: string;
  revokedAt: Date;
  source: (typeof MEMBERSHIP_REVOCATION_SOURCES)[keyof typeof MEMBERSHIP_REVOCATION_SOURCES];
}): Promise<void> {
  const org = await resolveOrgByClerkOrgId(input.clerkOrgId);
  if (!org) return;

  const existing = await db.membershipRevocation.findUnique({
    where: {
      organizationId_clerkUserId: {
        organizationId: org.id,
        clerkUserId: input.clerkUserId,
      },
    },
    select: { id: true, revokedAt: true },
  });

  if (!existing) {
    await db.membershipRevocation.create({
      data: {
        organizationId: org.id,
        clerkUserId: input.clerkUserId,
        revokedAt: input.revokedAt,
        source: input.source,
      },
    });
    return;
  }

  if (existing.revokedAt >= input.revokedAt) return;

  await db.membershipRevocation.update({
    where: { id: existing.id },
    data: { revokedAt: input.revokedAt, source: input.source },
  });
}

export async function isMembershipRevokedAt(input: {
  clerkOrgId: string;
  clerkUserId: string;
  eventTimestamp: Date;
}): Promise<boolean> {
  const org = await resolveOrgByClerkOrgId(input.clerkOrgId);
  if (!org) return false;
  const row = await db.membershipRevocation.findUnique({
    where: {
      organizationId_clerkUserId: {
        organizationId: org.id,
        clerkUserId: input.clerkUserId,
      },
    },
    select: { revokedAt: true },
  });
  return Boolean(row && row.revokedAt >= input.eventTimestamp);
}

export async function clearMembershipRevocationIfNewer(input: {
  clerkOrgId: string;
  clerkUserId: string;
  eventTimestamp: Date;
}): Promise<void> {
  const org = await resolveOrgByClerkOrgId(input.clerkOrgId);
  if (!org) return;
  await db.membershipRevocation.deleteMany({
    where: {
      organizationId: org.id,
      clerkUserId: input.clerkUserId,
      revokedAt: { lt: input.eventTimestamp },
    },
  });
}

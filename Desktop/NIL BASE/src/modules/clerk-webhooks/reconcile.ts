import { TransientDependencyError } from "@/lib/errors";
import {
  syncMembershipFromClerkWebhook,
  removeMembershipFromClerkWebhook,
  listMembershipsWithClerkUserForOrg,
  resolveOrgByClerkOrgId,
} from "@/modules/users-and-membership";
import type { OrgRole } from "@/lib/auth/types";
import { MEMBERSHIP_REVOCATION_SOURCES, recordMembershipRevocation } from "./revocations";

export type AuthoritativeMembershipGrant = {
  clerkOrgId: string;
  clerkUserId: string;
  role: OrgRole;
};

export type MembershipReconcileResult = {
  added: number;
  updated: number;
  revoked: number;
};

/**
 * Reconcile local organization memberships against an authorized snapshot of
 * Clerk memberships. Tests inject the snapshot; live recovery uses the same
 * function once an authorized Clerk listing is available.
 */
export async function reconcileMembershipsFromAuthoritativeSnapshot(
  grants: AuthoritativeMembershipGrant[],
  options: { clerkOrgId: string },
): Promise<MembershipReconcileResult> {
  const org = await resolveOrgByClerkOrgId(options.clerkOrgId);
  if (!org) {
    throw new TransientDependencyError(
      "Membership reconciliation is waiting for the local organization record.",
    );
  }

  const scoped = grants.filter((grant) => grant.clerkOrgId === options.clerkOrgId);
  const local = await listMembershipsWithClerkUserForOrg(org.id);
  const desired = new Map(scoped.map((grant) => [grant.clerkUserId, grant]));

  let added = 0;
  let updated = 0;
  let revoked = 0;

  for (const grant of scoped) {
    const existing = local.find((row) => row.user.clerkUserId === grant.clerkUserId);
    const membership = await syncMembershipFromClerkWebhook({
      clerkOrgId: grant.clerkOrgId,
      clerkUserId: grant.clerkUserId,
      role: grant.role,
    });
    if (!membership) {
      throw new TransientDependencyError(
        "Membership reconciliation is waiting for a local user record.",
      );
    }
    if (!existing) added += 1;
    else if (existing.role !== membership.role) updated += 1;
  }

  for (const row of local) {
    if (!desired.has(row.user.clerkUserId)) {
      await removeMembershipFromClerkWebhook({
        clerkOrgId: options.clerkOrgId,
        clerkUserId: row.user.clerkUserId,
      });
      await recordMembershipRevocation({
        clerkOrgId: options.clerkOrgId,
        clerkUserId: row.user.clerkUserId,
        revokedAt: new Date(),
        source: MEMBERSHIP_REVOCATION_SOURCES.RECONCILE,
      });
      revoked += 1;
    }
  }

  return { added, updated, revoked };
}

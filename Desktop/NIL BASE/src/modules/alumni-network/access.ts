import { requireOrgMembership } from "@/lib/auth";
import { requireLiveSession } from "@/lib/auth/require-live-session";
import { ForbiddenError } from "@/lib/errors";
import type { OrgRole, ResolvedOrgContext } from "@/lib/auth/types";
import type { NetworkPermission } from "./catalog";

/** Private pilot allowlist, fail closed. No demo-auth bypass is accepted here. */
export function isNetworkEnabled(orgId: string): boolean {
  const ids = (process.env["ALUMNI_NETWORK_ORG_IDS"] ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return process.env["ALUMNI_NETWORK_ENABLED"] === "true" && ids.includes(orgId);
}
export function canUseNetwork(role: OrgRole, permission: NetworkPermission): boolean {
  const roles: Record<NetworkPermission, readonly OrgRole[]> = {
    read: ["OWNER", "ADVISOR", "REVIEWER", "VIEWER"],
    manage: ["OWNER", "ADVISOR"],
    review: ["OWNER", "REVIEWER"],
  };
  return roles[permission].includes(role);
}
export async function requireNetworkAccess(
  orgId: string,
  permission: NetworkPermission,
): Promise<ResolvedOrgContext> {
  if (!isNetworkEnabled(orgId))
    throw new ForbiddenError("Alumni Network is not enabled for this organization.");
  const ctx = await requireOrgMembership(orgId);
  await requireLiveSession(ctx.user.clerkUserId);
  if (!canUseNetwork(ctx.role, permission)) throw new ForbiddenError();
  return ctx;
}

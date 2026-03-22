/**
 * Named input/output shapes for the orgs domain.
 * PRIVATE — do not import from outside this module. Use index.ts exports only.
 */
import type { OrgRole } from "@/lib/auth/types";

export type OrgType = "COLLECTIVE" | "AGENCY" | "LAW_FIRM" | "OPERATOR";

export interface CreateOrgInput {
  /** Display name for the organization. */
  name: string;
  type: OrgType;
  /** Internal User ID of the creator — they become the OWNER. */
  ownerUserId: string;
  /** Clerk org ID received from the Clerk management API after creating the Clerk org. */
  clerkOrgId: string;
}

export interface InviteMemberInput {
  orgId: string;
  email: string;
  role: OrgRole;
  /** Internal User ID of the person sending the invite. */
  invitedByUserId: string;
  /**
   * Clerk invitation ID returned from the Clerk management API.
   * Required for webhook reconciliation. Pass null only in tests.
   */
  clerkInvitationId: string | null;
  expiresAt?: Date;
}

export interface ChangeMembershipRoleInput {
  orgId: string;
  targetUserId: string;
  newRole: OrgRole;
  actorUserId: string;
}

export interface SetActiveOrgInput {
  userId: string;
  orgId: string;
}

export interface SyncOrgInput {
  clerkOrgId: string;
  name: string;
  /** If not provided, defaults to OPERATOR. */
  type?: OrgType;
}

export interface OrgSummary {
  id: string;
  clerkOrgId: string;
  name: string;
  type: OrgType;
  memberCount: number;
  createdAt: Date;
}

export interface OrgMemberSummary {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: OrgRole;
  joinedAt: Date;
}

export interface InvitationSummary {
  id: string;
  orgId: string;
  email: string;
  role: OrgRole;
  status: "PENDING" | "ACCEPTED" | "REVOKED";
  invitedByUserId: string;
  expiresAt: Date | null;
  createdAt: Date;
}

export interface ActiveOrgContext {
  orgId: string;
  orgName: string;
  orgType: OrgType;
  role: OrgRole;
}

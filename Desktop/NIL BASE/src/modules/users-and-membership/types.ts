import type { OrgRole } from "@/lib/auth/types";

export interface UserRecord {
  id: string;
  clerkUserId: string;
  email: string;
  name: string;
  mfaEnabled: boolean;
  activeOrganizationId: string | null;
  createdAt: Date;
}

export interface OrgMembershipRecord {
  id: string;
  orgId: string;
  userId: string;
  role: OrgRole;
  createdAt: Date;
}

export interface InvitationRecord {
  id: string;
  orgId: string;
  email: string;
  role: OrgRole;
  status: "PENDING" | "ACCEPTED" | "REVOKED";
  invitedByUserId: string;
  clerkInvitationId: string | null;
  expiresAt: Date | null;
  createdAt: Date;
}

export interface UpsertUserFromClerkInput {
  clerkUserId: string;
  email: string;
  name: string;
  mfaEnabled: boolean;
}

export interface SyncMembershipInput {
  clerkOrgId: string;
  clerkUserId: string;
  role: OrgRole;
}

export interface RemoveMembershipInput {
  clerkOrgId: string;
  clerkUserId: string;
}

export interface AcceptInvitationInput {
  clerkInvitationId: string;
  clerkOrgId: string;
  clerkUserId: string;
  role: OrgRole;
}

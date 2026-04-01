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

// ─── Org Config ───────────────────────────────────────────────────────────────

import type { DealStatus } from "@prisma/client";

/** Rule flags that control when a deal can advance through review gates. */
export interface OrgReviewRules {
  /**
   * When true (default), any OPEN or NEEDS_REVIEW risk issue blocks transition to READY.
   * When false, only HIGH/CRITICAL severity open issues block READY.
   */
  blockReadyOnAnyOpenIssue: boolean;
  /**
   * When true (default), any open issue blocks SUBMITTED.
   * When false, only CRITICAL severity open issues block SUBMITTED.
   */
  blockSubmitOnHighCriticalOnly: boolean;
}

export interface OrgIssueTypeEntry {
  code: string;
  label: string;
  defaultSeverity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

/** Org-level workflow template: partial override of allowed state transitions. */
export interface OrgWorkflowTemplate {
  /** Only transitions listed here replace the system defaults. Unlisted statuses keep defaults. */
  overrideTransitions?: Partial<Record<DealStatus, DealStatus[]>>;
}

export interface OrgConfigRecord {
  id: string;
  organizationId: string;
  reviewRules: OrgReviewRules;
  issueTypesCatalog: OrgIssueTypeEntry[];
  workflowTemplate: OrgWorkflowTemplate;
  updatedAt: Date;
}

export interface SetOrgReviewRulesInput {
  orgId: string;
  rules: Partial<OrgReviewRules>;
  actorUserId: string;
}

export interface SetOrgIssueTypeCatalogInput {
  orgId: string;
  catalog: OrgIssueTypeEntry[];
  actorUserId: string;
}

export interface SetOrgWorkflowTemplateInput {
  orgId: string;
  template: OrgWorkflowTemplate;
  actorUserId: string;
}

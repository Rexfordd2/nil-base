/**
 * Zod schemas for the orgs domain.
 * PRIVATE — do not import from outside this module.
 */
import { z } from "zod";

export const createOrgSchema = z.object({
  name: z.string().min(2).max(100).trim(),
  type: z.enum(["COLLECTIVE", "AGENCY", "LAW_FIRM", "OPERATOR"]),
});

export const inviteMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(["OWNER", "ADVISOR", "REVIEWER", "VIEWER", "ATHLETE"]),
});

export const changeMembershipRoleSchema = z.object({
  targetUserId: z.string().uuid(),
  newRole: z.enum(["OWNER", "ADVISOR", "REVIEWER", "VIEWER", "ATHLETE"]),
});

export const setActiveOrgSchema = z.object({
  orgId: z.string().uuid(),
});

// ─── Org Config validators ─────────────────────────────────────────────────

export const orgReviewRulesSchema = z.object({
  blockReadyOnAnyOpenIssue: z.boolean(),
  blockSubmitOnHighCriticalOnly: z.boolean(),
});

export const orgIssueTypeEntrySchema = z.object({
  code: z.string().min(1).max(100).regex(/^[A-Z0-9_]+$/, "code must be UPPER_SNAKE_CASE"),
  label: z.string().min(1).max(200),
  defaultSeverity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
});

export const orgIssueTypeCatalogSchema = z.array(orgIssueTypeEntrySchema).min(0).max(100);

export const orgWorkflowTemplateSchema = z.object({
  overrideTransitions: z
    .record(
      z.enum(["DRAFT", "REVIEW", "NEEDS_INFO", "READY", "SUBMITTED", "REVISED", "CLOSED"]),
      z.array(z.enum(["DRAFT", "REVIEW", "NEEDS_INFO", "READY", "SUBMITTED", "REVISED", "CLOSED"])),
    )
    .optional(),
});

export const setOrgReviewRulesSchema = z.object({
  orgId: z.string().uuid(),
  rules: orgReviewRulesSchema.partial(),
  actorUserId: z.string().uuid(),
});

export const setOrgIssueTypeCatalogSchema = z.object({
  orgId: z.string().uuid(),
  catalog: orgIssueTypeCatalogSchema,
  actorUserId: z.string().uuid(),
});

export const setOrgWorkflowTemplateSchema = z.object({
  orgId: z.string().uuid(),
  template: orgWorkflowTemplateSchema,
  actorUserId: z.string().uuid(),
});

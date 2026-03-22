/**
 * Zod validators for the review domain.
 * PRIVATE — do not import from outside this module.
 */
import { z } from "zod";

const RISK_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
const RISK_STATUSES = ["OPEN", "NEEDS_REVIEW", "RESOLVED", "DISMISSED"] as const;

export const assignReviewerSchema = z.object({
  /** UUID of the reviewer to assign. Null or omitted to unassign. */
  reviewerUserId: z.string().uuid().nullable().optional(),
});

export const createRiskIssueSchema = z.object({
  dealId: z.string().uuid(),
  type: z.string().min(1).max(100),
  severity: z.enum(RISK_SEVERITIES),
  note: z.string().max(1000).optional(),
  reviewerUserId: z.string().uuid().optional(),
});

export const updateRiskIssueSchema = z.object({
  type: z.string().min(1).max(100).optional(),
  severity: z.enum(RISK_SEVERITIES).optional(),
  status: z.enum(RISK_STATUSES).optional(),
  note: z.string().max(1000).optional(),
  resolutionNote: z.string().max(2000).optional(),
  reviewerUserId: z.string().uuid().nullable().optional(),
});

export const resolveRiskIssueSchema = z.object({
  resolutionNote: z.string().min(1, "Resolution note is required to resolve an issue").max(2000),
});

export const dismissRiskIssueSchema = z.object({
  resolutionNote: z.string().max(2000).optional(),
});

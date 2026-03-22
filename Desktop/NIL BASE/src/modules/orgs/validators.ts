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

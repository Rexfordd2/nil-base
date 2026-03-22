import { z } from "zod";

export const upsertUserFromClerkSchema = z.object({
  clerkUserId: z.string().min(1),
  email: z.string().email(),
  name: z.string().min(1),
  mfaEnabled: z.boolean(),
});

export const syncMembershipSchema = z.object({
  clerkOrgId: z.string().min(1),
  clerkUserId: z.string().min(1),
  role: z.enum(["OWNER", "ADVISOR", "REVIEWER", "VIEWER", "ATHLETE"]),
});

export const removeMembershipSchema = z.object({
  clerkOrgId: z.string().min(1),
  clerkUserId: z.string().min(1),
});

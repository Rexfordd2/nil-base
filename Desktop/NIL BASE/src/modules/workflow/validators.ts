import { z } from "zod";

export const transitionDealSchema = z.object({
  dealId: z.string().cuid(),
  toStatus: z.enum([
    "DRAFT",
    "REVIEW",
    "NEEDS_INFO",
    "READY",
    "SUBMITTED",
    "REVISED",
    "CLOSED",
  ]),
});

import { z } from "zod";

export const extractionJobSchema = z.object({
  documentId: z.string().cuid(),
  dealId: z.string().cuid(),
  orgId: z.string().cuid(),
});

export const summaryDraftSchema = z.object({
  packetId: z.string().cuid(),
  dealId: z.string().cuid(),
  orgId: z.string().cuid(),
});

import { z } from "zod";

export const extractionJobSchema = z.object({
  documentId: z.string().uuid("documentId must be a UUID"),
  dealId: z.string().uuid("dealId must be a UUID"),
  orgId: z.string().uuid("orgId must be a UUID"),
});

export const summaryDraftSchema = z.object({
  dealId: z.string().uuid("dealId must be a UUID"),
  packetId: z.string().uuid("packetId must be a UUID"),
  orgId: z.string().uuid("orgId must be a UUID"),
});

export const acceptSuggestionSchema = z.object({
  suggestionId: z.string().uuid("suggestionId must be a UUID"),
  editedContent: z.string().min(1).max(10000).optional(),
});

export const rejectSuggestionSchema = z.object({
  suggestionId: z.string().uuid("suggestionId must be a UUID"),
  reviewerNote: z.string().max(2000).optional(),
});

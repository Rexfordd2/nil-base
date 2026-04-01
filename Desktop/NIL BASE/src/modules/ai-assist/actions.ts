"use server";
/**
 * ai-assist — server actions for reviewer UI.
 *
 * These actions are called from deal-detail and packet pages.
 * They delegate to service functions which enforce permissions internally.
 * Input validation is performed here at the action boundary before any DB access.
 */
import { z } from "zod";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import {
  listAiSuggestionsForDeal,
  acceptAiSuggestion,
  rejectAiSuggestion,
} from "./service";
import { insertRiskIssueFromAiSuggestion } from "@/modules/review/service";
import type { AiSuggestionRecord } from "./types";

const orgDealSchema = z.object({ orgId: z.string().uuid(), dealId: z.string().uuid() });
const orgSuggestionSchema = z.object({ orgId: z.string().uuid(), suggestionId: z.string().uuid() });

export async function listAiSuggestionsForDealAction(
  orgId: string,
  dealId: string,
): Promise<AiSuggestionRecord[]> {
  const parsed = orgDealSchema.safeParse({ orgId, dealId });
  if (!parsed.success) return [];
  return listAiSuggestionsForDeal(parsed.data.orgId, parsed.data.dealId);
}

export async function acceptAiSuggestionAction(
  orgId: string,
  suggestionId: string,
  editedContent?: string,
): Promise<{ ok: boolean; error?: string; riskIssueId?: string }> {
  const parsedIds = orgSuggestionSchema.safeParse({ orgId, suggestionId });
  if (!parsedIds.success) {
    return { ok: false, error: "Invalid org or suggestion ID" };
  }
  const editedSchema = z.string().max(5000).optional();
  const parsedEdit = editedSchema.safeParse(editedContent);
  if (!parsedEdit.success) {
    return { ok: false, error: "Edited content too long" };
  }
  try {
    const suggestion = await acceptAiSuggestion({
      orgId: parsedIds.data.orgId,
      suggestionId: parsedIds.data.suggestionId,
      ...(parsedEdit.data !== undefined ? { editedContent: parsedEdit.data } : {}),
    });

    // For accepted RED_FLAG suggestions, automatically create a RiskIssue.
    if ((suggestion.status === "ACCEPTED" || suggestion.status === "EDITED") && suggestion.kind === "RED_FLAG") {
      const authResult = await auth();
      const userId = authResult.userId;
      if (userId) {
        const issue = await insertRiskIssueFromAiSuggestion({
          orgId,
          dealId: suggestion.dealId!,
          suggestionId: suggestion.id,
          label: suggestion.label,
          content: suggestion.content,
          sourceSnippet: suggestion.sourceSnippet,
          actorUserId: userId,
        });
        if (suggestion.dealId) {
          revalidatePath(`/dashboard/athletes`);
        }
        return { ok: true, riskIssueId: issue.id };
      }
    }

    if (suggestion.dealId) {
      revalidatePath(`/dashboard/athletes`);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown error" };
  }
}

export async function rejectAiSuggestionAction(
  orgId: string,
  suggestionId: string,
  reviewerNote?: string,
): Promise<{ ok: boolean; error?: string }> {
  const parsedIds = orgSuggestionSchema.safeParse({ orgId, suggestionId });
  if (!parsedIds.success) {
    return { ok: false, error: "Invalid org or suggestion ID" };
  }
  const noteSchema = z.string().max(1000).optional();
  const parsedNote = noteSchema.safeParse(reviewerNote);
  if (!parsedNote.success) {
    return { ok: false, error: "Reviewer note too long" };
  }
  try {
    await rejectAiSuggestion({
      orgId: parsedIds.data.orgId,
      suggestionId: parsedIds.data.suggestionId,
      ...(parsedNote.data !== undefined ? { reviewerNote: parsedNote.data } : {}),
    });
    revalidatePath(`/dashboard/athletes`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown error" };
  }
}

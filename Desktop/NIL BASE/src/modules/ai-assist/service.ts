/**
 * ai-assist — public service functions.
 *
 * AI safety rules enforced here:
 * 1. All functions degrade gracefully — they return a failed result, not an exception.
 * 2. Every output includes source snippets. Never return unsupported assertions.
 * 3. Prompts always include structured context from deal + athlete + document records.
 * 4. AI jobs run asynchronously via the worker — these functions are called FROM the worker.
 * 5. No floating chatbot. AI is only invoked from intake, review, and packet generation.
 *
 * TODO (Phase 4 / step 4.1): implement.
 */
import type { ExtractionJobInput, ExtractionResult, SummaryDraftInput, SummaryDraftResult } from "./types";

export async function extractClausesFromDocument(
  _input: ExtractionJobInput,
): Promise<ExtractionResult> {
  return {
    success: false,
    extractedFields: {},
    sourceSnippets: {},
    failureReason: "ai-assist is not yet implemented — Phase 4 / step 4.1",
  };
}

export async function draftPacketSummary(
  _input: SummaryDraftInput,
): Promise<SummaryDraftResult> {
  return {
    success: false,
    summary: null,
    sourceSnippets: [],
    failureReason: "ai-assist is not yet implemented — Phase 4 / step 4.1",
  };
}

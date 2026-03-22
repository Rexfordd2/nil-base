/**
 * ai-assist — public module entrypoint.
 * Called ONLY from worker job handlers. Never from UI components or server actions directly.
 */
export { extractClausesFromDocument, draftPacketSummary } from "./service";
export type { ExtractionResult, SummaryDraftResult } from "./types";

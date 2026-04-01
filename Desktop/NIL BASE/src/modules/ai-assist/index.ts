/**
 * ai-assist — public API barrel.
 *
 * Only web-side and context-builder functions are exported here.
 * Persistence helpers (persistDocumentExtractionResults, persistPacketSummaryResults)
 * are intentionally NOT exported — they are called directly by worker handlers
 * using deep imports to keep the async boundary clear.
 */
export {
  // Context builders
  buildAiContextForDeal,
  buildAiContextForPacket,
  // Extraction functions (worker-side only — returns failure when no API key)
  extractDocumentTerms,
  extractDocumentClauses,
  suggestIncompleteSubmissionQuestions,
  draftPacketSummary,
  // Web-side reviewer functions
  listAiSuggestionsForDeal,
  acceptAiSuggestion,
  rejectAiSuggestion,
  getAiSourceSnippets,
} from "./service";

export type {
  AiSuggestionRecord,
  AiRunRecord,
  AiSuggestionKind,
  AiSuggestionStatus,
  DealAiContext,
  PacketAiContext,
  AcceptAiSuggestionInput,
  RejectAiSuggestionInput,
} from "./types";

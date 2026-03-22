export interface ExtractionJobInput {
  documentId: string;
  dealId: string;
  orgId: string;
}

export interface ExtractionResult {
  success: boolean;
  extractedFields: Record<string, unknown>;
  sourceSnippets: Record<string, string>;
  failureReason?: string;
}

export interface SummaryDraftInput {
  packetId: string;
  dealId: string;
  orgId: string;
}

export interface SummaryDraftResult {
  success: boolean;
  summary: string | null;
  sourceSnippets: string[];
  failureReason?: string;
}

export interface RedFlagInput {
  dealId: string;
  orgId: string;
  documentId?: string;
}

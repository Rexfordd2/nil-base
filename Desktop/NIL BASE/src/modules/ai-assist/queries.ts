/**
 * PRIVATE — do not import from outside this module.
 * AI assist only WRITES to other domains (deals, review) via their service APIs.
 * It does not own a primary data table beyond prompt logs.
 * TODO (Phase 4 / step 4.1): implement prompt log insert.
 */
import { db } from "@/lib/database";

export async function insertPromptLog(_data: {
  jobType: string;
  orgId: string;
  inputContext: Record<string, unknown>;
  modelId: string;
  outputRaw: string;
  latencyMs: number;
}) {
  void db;
  throw new Error("insertPromptLog not implemented — Phase 4 / step 4.1");
}

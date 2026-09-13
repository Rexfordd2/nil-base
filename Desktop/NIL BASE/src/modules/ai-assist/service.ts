/**
 * ai-assist — public service functions.
 *
 * Split into two categories:
 *
 * WORKER-SIDE functions (buildAiContextForDeal, buildAiContextForPacket,
 * extractDocumentTerms, extractDocumentClauses, suggestIncompleteSubmissionQuestions,
 * draftPacketSummary) — called ONLY from worker job handlers, never from pages
 * or server actions. They read OPENAI_API_KEY from process.env at call time.
 * When the key is absent the function returns a typed failure result, not an
 * exception, so the deterministic fallback (manual workflow) is always preserved.
 *
 * WEB-SIDE functions (listAiSuggestionsForDeal, acceptAiSuggestion,
 * rejectAiSuggestion, getAiSourceSnippets) — called from server actions.
 * They require org access and emit audit events.
 *
 * Hard rules:
 * - No automatic workflow/status changes.
 * - No automatic risk escalation without reviewer action.
 * - All AI output is marked PENDING_REVIEW until a human decides.
 */
import type { Prisma } from "@prisma/client";
import { requireOrgAccess } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { createAuditEvent } from "@/modules/audit";
import { callChatCompletion } from "@/lib/ai/llm-client";
import {
  insertAiRun,
  updateAiRun,
  insertAiSuggestions,
  findAiSuggestionById,
  findAiSuggestionsByDeal,
  updateAiSuggestionStatus,
  findDealContextForAi,
  findPacketContextForAi,
  updateDocumentExtractionStatus,
  updatePacketAiSummary,
  markPacketSummaryAiGenerated,
} from "./queries";
import {
  acceptSuggestionSchema,
  rejectSuggestionSchema,
} from "./validators";
import type {
  DealAiContext,
  PacketAiContext,
  ExtractionJobInput,
  ExtractionResult,
  SummaryDraftInput,
  SummaryDraftResult,
  AiRunRecord,
  AiSuggestionRecord,
  AcceptAiSuggestionInput,
  RejectAiSuggestionInput,
} from "./types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toAiRunRecord(row: {
  id: string;
  organizationId: string;
  jobType: string;
  status: string;
  documentId: string | null;
  dealId: string | null;
  packetId: string | null;
  failureReason: string | null;
  latencyMs: number | null;
  modelId: string | null;
  createdAt: Date;
}): AiRunRecord {
  return {
    id: row.id,
    orgId: row.organizationId,
    jobType: row.jobType as AiRunRecord["jobType"],
    status: row.status as AiRunRecord["status"],
    documentId: row.documentId,
    dealId: row.dealId,
    packetId: row.packetId,
    failureReason: row.failureReason,
    latencyMs: row.latencyMs,
    modelId: row.modelId,
    createdAt: row.createdAt,
  };
}

function toSuggestionRecord(row: {
  id: string;
  organizationId: string;
  runId: string;
  dealId: string | null;
  documentId: string | null;
  packetId: string | null;
  kind: string;
  label: string;
  content: string;
  sourceSnippet: string | null;
  editedContent: string | null;
  status: string;
  reviewerNote: string | null;
  decidedByUserId: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}): AiSuggestionRecord {
  return {
    id: row.id,
    orgId: row.organizationId,
    runId: row.runId,
    dealId: row.dealId,
    documentId: row.documentId,
    packetId: row.packetId,
    kind: row.kind as AiSuggestionRecord["kind"],
    label: row.label,
    content: row.content,
    sourceSnippet: row.sourceSnippet,
    editedContent: row.editedContent,
    status: row.status as AiSuggestionRecord["status"],
    reviewerNote: row.reviewerNote,
    decidedByUserId: row.decidedByUserId,
    decidedAt: row.decidedAt,
    createdAt: row.createdAt,
  };
}

const MAX_DOCUMENT_TEXT_CHARS = 40_000;

// ─── Context builders (called from worker handlers) ───────────────────────────

/**
 * Builds a sanitised, serialisable deal context object for use in AI prompts.
 * Contains no secrets, no raw file blobs, and no org-private information
 * beyond what is needed for extraction. Safe to store as inputContextJson.
 */
export async function buildAiContextForDeal(
  orgId: string,
  dealId: string,
): Promise<DealAiContext | null> {
  const deal = await findDealContextForAi(dealId, orgId);
  if (!deal) return null;

  const athlete = deal.athlete;
  const toNum = (v: unknown) => {
    if (v === null || v === undefined) return null;
    if (typeof v === "number") return v;
    if (typeof v === "object" && v !== null && typeof (v as { toNumber?: () => number }).toNumber === "function") {
      return (v as { toNumber: () => number }).toNumber();
    }
    const n = Number(v);
    return isNaN(n) ? null : n;
  };

  return {
    orgId,
    dealId,
    athleteName: athlete ? `${athlete.firstName} ${athlete.lastName}` : "Unknown",
    athleteSport: athlete?.sport ?? "Unknown",
    athleteEligibilityStatus: athlete?.eligibilityStatus ?? "Unknown",
    dealTitle: deal.title,
    dealCategory: deal.category,
    counterpartyName: deal.counterpartyName,
    compensationValue: toNum(deal.compensationValue),
    compensationStructure: deal.compensationStructure,
    startDate: deal.startDate?.toISOString() ?? null,
    endDate: deal.endDate?.toISOString() ?? null,
    openIssueCount: deal._count.riskIssues,
    documentCount: deal._count.documents,
    deliverableCount: deal._count.deliverables,
  };
}

/**
 * Builds a sanitised packet context for use in AI summary prompts.
 */
export async function buildAiContextForPacket(
  orgId: string,
  packetId: string,
): Promise<PacketAiContext | null> {
  const packet = await findPacketContextForAi(packetId, orgId);
  if (!packet) return null;

  const deal = packet.deal;
  const athlete = deal?.athlete;

  return {
    orgId,
    packetId,
    dealId: packet.dealId,
    athleteName: athlete ? `${athlete.firstName} ${athlete.lastName}` : "Unknown",
    dealTitle: deal?.title ?? "Unknown",
    dealCategory: deal?.category ?? "Unknown",
    openIssueCount: deal?.riskIssues.length ?? 0,
    resolvedIssueCount: 0,
    documentCount: deal?._count.documents ?? 0,
    summaryJson: packet.summaryJson as Record<string, unknown> | null,
  };
}

// ─── Extraction service functions (worker-side) ───────────────────────────────

/**
 * Extracts key terms from a document.
 * Reads OPENAI_API_KEY from process.env — returns failure result when absent.
 */
export async function extractDocumentTerms(
  input: ExtractionJobInput & { documentText: string; context: DealAiContext },
): Promise<ExtractionResult> {
  const system = `You are a NIL contract analyst. Extract key business terms from the provided contract text.
Return a JSON object with this exact structure:
{
  "keyTerms": [
    { "label": "string", "content": "string", "sourceSnippet": "verbatim quoted text" }
  ]
}
Rules:
- Only include terms explicitly present in the document.
- sourceSnippet must be a verbatim quote from the document (max 300 chars).
- If a term is not present, omit it — do not invent values.
- Return at most 15 key terms.`;

  const user = `Deal context:
- Athlete: ${input.context.athleteName} (${input.context.athleteSport})
- Deal: ${input.context.dealTitle} — ${input.context.dealCategory}
- Counterparty: ${input.context.counterpartyName ?? "Unknown"}

Document text (truncated to ${MAX_DOCUMENT_TEXT_CHARS} chars):
${input.documentText.slice(0, MAX_DOCUMENT_TEXT_CHARS)}`;

  const result = await callChatCompletion(system, user, { maxTokens: 1500, temperature: 0 });
  if (!result.success || !result.raw) {
    return {
      success: false,
      failureReason: result.failureReason ?? "LLM call failed",
      keyTerms: [],
      clauses: [],
      redFlags: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  }

  try {
    const parsed = JSON.parse(result.raw) as {
      keyTerms?: Array<{ label?: string; content?: string; sourceSnippet?: string }>;
    };
    return {
      success: true,
      keyTerms: (parsed.keyTerms ?? []).map((t) => ({
        label: String(t.label ?? ""),
        content: String(t.content ?? ""),
        sourceSnippet: t.sourceSnippet ? { text: t.sourceSnippet } : null,
      })),
      clauses: [],
      redFlags: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  } catch {
    return {
      success: false,
      failureReason: "Failed to parse model response as JSON",
      keyTerms: [],
      clauses: [],
      redFlags: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  }
}

/**
 * Extracts clauses and red flags from a document.
 * Reads OPENAI_API_KEY from process.env — returns failure result when absent.
 */
export async function extractDocumentClauses(
  input: ExtractionJobInput & { documentText: string; context: DealAiContext },
): Promise<ExtractionResult> {
  const system = `You are a NIL contract analyst. Extract contractual clauses and potential risk flags from the provided text.
Return a JSON object with this exact structure:
{
  "clauses": [
    { "label": "string", "content": "string", "sourceSnippet": "verbatim quoted text" }
  ],
  "redFlags": [
    { "label": "string", "content": "string", "severity": "LOW|MEDIUM|HIGH|CRITICAL", "sourceSnippet": "verbatim quoted text" }
  ]
}
Rules:
- Only include items explicitly present in the document.
- sourceSnippet must be a verbatim quote (max 300 chars).
- Severity: CRITICAL = violates NCAA/conference rules; HIGH = major financial or legal exposure;
  MEDIUM = concerning but manageable; LOW = minor disclosure gap.
- Return at most 10 clauses and 5 red flags.`;

  const user = `Deal context:
- Athlete: ${input.context.athleteName} (${input.context.athleteSport}, ${input.context.athleteEligibilityStatus})
- Deal: ${input.context.dealTitle} — ${input.context.dealCategory}
- Counterparty: ${input.context.counterpartyName ?? "Unknown"}

Document text:
${input.documentText.slice(0, MAX_DOCUMENT_TEXT_CHARS)}`;

  const result = await callChatCompletion(system, user, { maxTokens: 2000, temperature: 0 });
  if (!result.success || !result.raw) {
    return {
      success: false,
      failureReason: result.failureReason ?? "LLM call failed",
      keyTerms: [],
      clauses: [],
      redFlags: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  }

  try {
    const parsed = JSON.parse(result.raw) as {
      clauses?: Array<{ label?: string; content?: string; sourceSnippet?: string }>;
      redFlags?: Array<{ label?: string; content?: string; severity?: string; sourceSnippet?: string }>;
    };
    return {
      success: true,
      keyTerms: [],
      clauses: (parsed.clauses ?? []).map((c) => ({
        label: String(c.label ?? ""),
        content: String(c.content ?? ""),
        sourceSnippet: c.sourceSnippet ? { text: c.sourceSnippet } : null,
      })),
      redFlags: (parsed.redFlags ?? []).map((f) => ({
        label: String(f.label ?? ""),
        content: String(f.content ?? ""),
        severity: (["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(String(f.severity))
          ? f.severity
          : "MEDIUM") as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
        sourceSnippet: f.sourceSnippet ? { text: f.sourceSnippet } : null,
      })),
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  } catch {
    return {
      success: false,
      failureReason: "Failed to parse model response as JSON",
      keyTerms: [],
      clauses: [],
      redFlags: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  }
}

/**
 * Suggests follow-up questions for incomplete submissions.
 * Reads OPENAI_API_KEY from process.env.
 */
export async function suggestIncompleteSubmissionQuestions(
  input: SummaryDraftInput & { context: DealAiContext },
): Promise<SummaryDraftResult> {
  const system = `You are an NIL deal compliance advisor. Based on the deal information provided, suggest specific follow-up questions for fields that appear incomplete or risky.
Return a JSON object:
{
  "followUpQuestions": [
    { "question": "string", "missingField": "string", "sourceSnippet": null }
  ]
}
Rules:
- Only suggest questions for fields that appear incomplete based on the context.
- Keep questions specific and actionable.
- Return at most 6 questions.`;

  const user = `Deal summary:
- Athlete: ${input.context.athleteName} (${input.context.athleteSport}, ${input.context.athleteEligibilityStatus})
- Deal: ${input.context.dealTitle} — ${input.context.dealCategory}
- Counterparty: ${input.context.counterpartyName ?? "NOT SET"}
- Compensation: ${input.context.compensationValue ?? "NOT SET"} (${input.context.compensationStructure ?? "structure unknown"})
- Start/End: ${input.context.startDate ?? "NOT SET"} / ${input.context.endDate ?? "NOT SET"}
- Documents attached: ${input.context.documentCount}
- Deliverables: ${input.context.deliverableCount}
- Open risk issues: ${input.context.openIssueCount}`;

  const result = await callChatCompletion(system, user, { maxTokens: 800, temperature: 0.1 });
  if (!result.success || !result.raw) {
    return {
      success: false,
      failureReason: result.failureReason ?? "LLM call failed",
      narrativeSummary: null,
      followUpQuestions: [],
      sourceSnippets: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  }

  try {
    const parsed = JSON.parse(result.raw) as {
      followUpQuestions?: Array<{ question?: string; missingField?: string }>;
    };
    return {
      success: true,
      narrativeSummary: null,
      followUpQuestions: (parsed.followUpQuestions ?? []).map((q) => ({
        question: String(q.question ?? ""),
        missingField: String(q.missingField ?? ""),
        sourceSnippet: null,
      })),
      sourceSnippets: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  } catch {
    return {
      success: false,
      failureReason: "Failed to parse model response as JSON",
      narrativeSummary: null,
      followUpQuestions: [],
      sourceSnippets: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  }
}

/**
 * Drafts a narrative packet summary from structured packet context.
 * Reads OPENAI_API_KEY from process.env.
 */
export async function draftPacketSummary(
  input: SummaryDraftInput & { context: PacketAiContext },
): Promise<SummaryDraftResult> {
  const system = `You are an NIL deal advisor. Draft a concise narrative summary of this NIL deal packet suitable for a compliance review.
Return a JSON object:
{
  "narrativeSummary": "string (2-4 sentences)",
  "sourceSnippets": []
}
Rules:
- Base the summary only on the provided structured data.
- Do not include information not present in the context.
- Keep it factual, professional, and under 200 words.`;

  const user = `Packet context:
- Athlete: ${input.context.athleteName}
- Deal: ${input.context.dealTitle} (${input.context.dealCategory})
- Open risk issues: ${input.context.openIssueCount}
- Documents: ${input.context.documentCount}
- Structured summary data: ${JSON.stringify(input.context.summaryJson ?? {}, null, 2).slice(0, 3000)}`;

  const result = await callChatCompletion(system, user, { maxTokens: 500, temperature: 0.2 });
  if (!result.success || !result.raw) {
    return {
      success: false,
      failureReason: result.failureReason ?? "LLM call failed",
      narrativeSummary: null,
      followUpQuestions: [],
      sourceSnippets: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  }

  try {
    const parsed = JSON.parse(result.raw) as {
      narrativeSummary?: string;
    };
    return {
      success: true,
      narrativeSummary: parsed.narrativeSummary ?? null,
      followUpQuestions: [],
      sourceSnippets: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  } catch {
    return {
      success: false,
      failureReason: "Failed to parse model response as JSON",
      narrativeSummary: null,
      followUpQuestions: [],
      sourceSnippets: [],
      modelId: result.modelId,
      latencyMs: result.latencyMs,
    };
  }
}

// ─── Web-side reviewer functions ──────────────────────────────────────────────

/**
 * Returns all AI suggestions for a deal, newest first.
 * Requires deal:read permission.
 */
export async function listAiSuggestionsForDeal(
  orgId: string,
  dealId: string,
): Promise<AiSuggestionRecord[]> {
  await requireOrgAccess(orgId, "deal:read");
  const rows = await findAiSuggestionsByDeal(dealId, orgId);
  return rows.map(toSuggestionRecord);
}

/**
 * Accepts an AI suggestion and takes the appropriate downstream action:
 * - RED_FLAG: caller is responsible for also calling createRiskIssue (from review module).
 * - PACKET_SUMMARY: writes the accepted narrative to the linked packet.
 * - Others: marks ACCEPTED with no additional side effects.
 *
 * Requires review:resolve permission.
 * Emits: ai.suggestion.accepted
 */
export async function acceptAiSuggestion(
  input: AcceptAiSuggestionInput,
): Promise<AiSuggestionRecord> {
  const ctx = await requireOrgAccess(input.orgId, "review:resolve");

  const parsed = acceptSuggestionSchema.safeParse({
    suggestionId: input.suggestionId,
    editedContent: input.editedContent,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid suggestion accept input",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const suggestion = await findAiSuggestionById(parsed.data.suggestionId, input.orgId);
  if (!suggestion) throw new NotFoundError("AiSuggestion", parsed.data.suggestionId);

  if (suggestion.status !== "PENDING_REVIEW") {
    throw new ValidationError(
      `Suggestion is already ${suggestion.status} and cannot be accepted again`,
    );
  }

  const isEdited = !!parsed.data.editedContent && parsed.data.editedContent !== suggestion.content;
  const newStatus = isEdited ? "EDITED" : "ACCEPTED";

  const updated = await updateAiSuggestionStatus(parsed.data.suggestionId, input.orgId, {
    status: newStatus,
    editedContent: isEdited ? (parsed.data.editedContent ?? null) : null,
    decidedByUserId: ctx.user.userId,
  });

  // Side effect: for accepted PACKET_SUMMARY suggestions, write to the packet.
  if ((newStatus === "ACCEPTED" || newStatus === "EDITED") && suggestion.kind === "PACKET_SUMMARY" && suggestion.packetId) {
    const content = (isEdited ? parsed.data.editedContent : suggestion.content) ?? suggestion.content;
    await updatePacketAiSummary(suggestion.packetId, input.orgId, {
      summary: content,
      summarySourceSnippets: suggestion.sourceSnippet ? [{ text: suggestion.sourceSnippet }] : [],
      aiSuggestionId: suggestion.id,
    });
  }

  await createAuditEvent({
    orgId: input.orgId,
    actorUserId: ctx.user.userId,
    entityType: "AiSuggestion",
    entityId: suggestion.id,
    action: "ai.suggestion.accepted",
    after: {
      kind: suggestion.kind,
      dealId: suggestion.dealId,
      status: newStatus,
      wasEdited: isEdited,
    },
  });

  return toSuggestionRecord(updated);
}

/**
 * Rejects an AI suggestion. No downstream record is created or modified.
 * Requires review:resolve permission.
 * Emits: ai.suggestion.rejected
 */
export async function rejectAiSuggestion(
  input: RejectAiSuggestionInput,
): Promise<AiSuggestionRecord> {
  const ctx = await requireOrgAccess(input.orgId, "review:resolve");

  const parsed = rejectSuggestionSchema.safeParse({
    suggestionId: input.suggestionId,
    reviewerNote: input.reviewerNote,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid suggestion reject input",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const suggestion = await findAiSuggestionById(parsed.data.suggestionId, input.orgId);
  if (!suggestion) throw new NotFoundError("AiSuggestion", parsed.data.suggestionId);

  if (suggestion.status !== "PENDING_REVIEW") {
    throw new ValidationError(
      `Suggestion is already ${suggestion.status} and cannot be rejected again`,
    );
  }

  const updated = await updateAiSuggestionStatus(parsed.data.suggestionId, input.orgId, {
    status: "REJECTED",
    reviewerNote: parsed.data.reviewerNote ?? null,
    decidedByUserId: ctx.user.userId,
  });

  await createAuditEvent({
    orgId: input.orgId,
    actorUserId: ctx.user.userId,
    entityType: "AiSuggestion",
    entityId: suggestion.id,
    action: "ai.suggestion.rejected",
    after: { kind: suggestion.kind, dealId: suggestion.dealId },
  });

  return toSuggestionRecord(updated);
}

/**
 * Returns the source snippet texts for a suggestion.
 * For use in UI provenance display. Requires deal:read.
 */
export async function getAiSourceSnippets(
  orgId: string,
  suggestionId: string,
): Promise<string[]> {
  await requireOrgAccess(orgId, "deal:read");
  const suggestion = await findAiSuggestionById(suggestionId, orgId);
  if (!suggestion) return [];
  if (!suggestion.sourceSnippet) return [];
  return [suggestion.sourceSnippet];
}

// ─── Persistence helpers (called by worker handlers) ─────────────────────────

/**
 * Persists the output of a document extraction run: creates AiRun + AiSuggestion records
 * and updates the document extractionStatus to DONE or FAILED.
 * Called from the worker handler only — not exported from index.ts.
 */
export async function persistDocumentExtractionResults(
  data: {
    orgId: string;
    documentId: string;
    dealId: string;
    result: ExtractionResult;
    inputContext: DealAiContext;
  },
  tx?: Prisma.TransactionClient,
): Promise<AiRunRecord> {
  const run = await insertAiRun(
    {
      organizationId: data.orgId,
      jobType: "DOCUMENT_EXTRACTION",
      documentId: data.documentId,
      dealId: data.dealId,
      inputContextJson: data.inputContext as unknown as Record<string, unknown>,
    },
    tx,
  );

  if (!data.result.success) {
    const updated = await updateAiRun(
      run.id,
      data.orgId,
      {
        status: "FAILED",
        failureReason: data.result.failureReason ?? "Unknown failure",
        latencyMs: data.result.latencyMs,
        modelId: data.result.modelId,
      },
      tx,
    );
    await updateDocumentExtractionStatus(data.documentId, data.orgId, "FAILED", tx);
    return toAiRunRecord(updated);
  }

  await updateAiRun(
    run.id,
    data.orgId,
    {
      status: "RUNNING",
      modelId: data.result.modelId,
    },
    tx,
  );

  const suggestions: Parameters<typeof insertAiSuggestions>[0] = [];

  for (const term of data.result.keyTerms) {
    if (!term.label || !term.content) continue;
    suggestions.push({
      organizationId: data.orgId,
      runId: run.id,
      dealId: data.dealId,
      documentId: data.documentId,
      kind: "KEY_TERM",
      label: term.label,
      content: term.content,
      sourceSnippet: term.sourceSnippet?.text ?? null,
    });
  }

  for (const clause of data.result.clauses) {
    if (!clause.label || !clause.content) continue;
    suggestions.push({
      organizationId: data.orgId,
      runId: run.id,
      dealId: data.dealId,
      documentId: data.documentId,
      kind: "CLAUSE_EXTRACTION",
      label: clause.label,
      content: clause.content,
      sourceSnippet: clause.sourceSnippet?.text ?? null,
    });
  }

  for (const flag of data.result.redFlags) {
    if (!flag.label || !flag.content) continue;
    suggestions.push({
      organizationId: data.orgId,
      runId: run.id,
      dealId: data.dealId,
      documentId: data.documentId,
      kind: "RED_FLAG",
      label: `[${flag.severity}] ${flag.label}`,
      content: flag.content,
      sourceSnippet: flag.sourceSnippet?.text ?? null,
    });
  }

  if (suggestions.length > 0) {
    await insertAiSuggestions(suggestions, tx);
  }

  const finalRun = await updateAiRun(
    run.id,
    data.orgId,
    {
      status: "COMPLETED",
      latencyMs: data.result.latencyMs,
    },
    tx,
  );
  await updateDocumentExtractionStatus(data.documentId, data.orgId, "DONE", tx);
  return toAiRunRecord(finalRun);
}

/**
 * Persists the output of a packet summary run: creates AiRun + AiSuggestion records.
 * Called from the worker handler only.
 */
export async function persistPacketSummaryResults(
  data: {
    orgId: string;
    dealId: string;
    packetId: string;
    result: SummaryDraftResult;
    inputContext: PacketAiContext;
  },
  tx?: Prisma.TransactionClient,
): Promise<AiRunRecord> {
  const run = await insertAiRun(
    {
      organizationId: data.orgId,
      jobType: "PACKET_SUMMARY",
      dealId: data.dealId,
      packetId: data.packetId,
      inputContextJson: data.inputContext as unknown as Record<string, unknown>,
    },
    tx,
  );

  if (!data.result.success) {
    const updated = await updateAiRun(
      run.id,
      data.orgId,
      {
        status: "FAILED",
        failureReason: data.result.failureReason ?? "Unknown failure",
        latencyMs: data.result.latencyMs,
        modelId: data.result.modelId,
      },
      tx,
    );
    return toAiRunRecord(updated);
  }

  await updateAiRun(
    run.id,
    data.orgId,
    { status: "RUNNING", modelId: data.result.modelId },
    tx,
  );

  const suggestions: Parameters<typeof insertAiSuggestions>[0] = [];

  if (data.result.narrativeSummary) {
    suggestions.push({
      organizationId: data.orgId,
      runId: run.id,
      dealId: data.dealId,
      packetId: data.packetId,
      kind: "PACKET_SUMMARY",
      label: "AI-drafted narrative summary",
      content: data.result.narrativeSummary,
      sourceSnippet: data.result.sourceSnippets[0]?.text ?? null,
    });
  }

  for (const q of data.result.followUpQuestions) {
    if (!q.question) continue;
    suggestions.push({
      organizationId: data.orgId,
      runId: run.id,
      dealId: data.dealId,
      packetId: data.packetId,
      kind: "FOLLOW_UP_QUESTION",
      label: `Follow-up: ${q.missingField || "incomplete field"}`,
      content: q.question,
      sourceSnippet: null,
    });
  }

  if (suggestions.length > 0) {
    await insertAiSuggestions(suggestions, tx);
  }

  const finalRun = await updateAiRun(
    run.id,
    data.orgId,
    {
      status: "COMPLETED",
      latencyMs: data.result.latencyMs,
    },
    tx,
  );
  await markPacketSummaryAiGenerated(data.packetId, data.orgId, tx);
  return toAiRunRecord(finalRun);
}

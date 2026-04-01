/**
 * Worker handler for "packet.ai-summary" jobs.
 *
 * Flow:
 * 1. Build packet AI context from DB.
 * 2. Call draftPacketSummary + suggestIncompleteSubmissionQuestions.
 * 3. Persist results (AiRun + AiSuggestion records).
 *
 * Failures are non-blocking — the deterministic packet content is unaffected.
 */
import { z } from "zod";
import {
  buildAiContextForDeal,
  buildAiContextForPacket,
  draftPacketSummary,
  suggestIncompleteSubmissionQuestions,
  persistPacketSummaryResults,
} from "@/modules/ai-assist/service";
import { createAuditEvent } from "@/modules/audit";

const packetAiSummaryPayloadSchema = z.object({
  packetId: z.string().uuid(),
  dealId: z.string().uuid(),
  orgId: z.string().uuid(),
});

type PacketAiSummaryPayload = z.infer<typeof packetAiSummaryPayloadSchema>;

export async function handlePacketAiSummary(
  job: { data: unknown },
): Promise<void> {
  const parsed = packetAiSummaryPayloadSchema.safeParse(job.data);
  if (!parsed.success) {
    console.error(
      "[packet-ai-summary] invalid job payload",
      JSON.stringify(parsed.error.flatten()),
    );
    return;
  }
  const { packetId, dealId, orgId } = parsed.data satisfies PacketAiSummaryPayload;

  await createAuditEvent({
    orgId,
    actorUserId: "system",
    entityType: "Packet",
    entityId: packetId,
    action: "ai.summary.started",
    metadata: { dealId, jobType: "PACKET_SUMMARY" },
  });

  const [packetContext, dealContext] = await Promise.all([
    buildAiContextForPacket(orgId, packetId),
    buildAiContextForDeal(orgId, dealId),
  ]);

  if (!packetContext) {
    await createAuditEvent({
      orgId,
      actorUserId: "system",
      entityType: "Packet",
      entityId: packetId,
      action: "ai.summary.failed",
      metadata: { reason: "Packet context not found", dealId },
    });
    return;
  }

  // Run summary + follow-up questions in parallel
  const [summaryResult, questionsResult] = await Promise.all([
    draftPacketSummary({ dealId, packetId, orgId, context: packetContext }),
    dealContext
      ? suggestIncompleteSubmissionQuestions({ dealId, packetId, orgId, context: dealContext })
      : Promise.resolve({
          success: false,
          failureReason: "Deal context not found",
          narrativeSummary: null,
          followUpQuestions: [],
          sourceSnippets: [],
          modelId: "n/a",
          latencyMs: 0,
        }),
  ]);

  // Merge: summary narrative from draftPacketSummary, questions from suggestIncompleteSubmissionQuestions
  const bothFailed = !summaryResult.success && !questionsResult.success;
  const mergedResult = {
    success: summaryResult.success || questionsResult.success,
    ...(bothFailed
      ? { failureReason: `Summary: ${summaryResult.failureReason ?? "failed"}; Questions: ${questionsResult.failureReason ?? "failed"}` }
      : {}),
    narrativeSummary: summaryResult.narrativeSummary,
    followUpQuestions: questionsResult.followUpQuestions,
    sourceSnippets: summaryResult.sourceSnippets,
    modelId: summaryResult.modelId || questionsResult.modelId,
    latencyMs: Math.max(summaryResult.latencyMs, questionsResult.latencyMs),
  };

  await persistPacketSummaryResults({
    orgId,
    dealId,
    packetId,
    result: mergedResult,
    inputContext: packetContext,
  });

  await createAuditEvent({
    orgId,
    actorUserId: "system",
    entityType: "Packet",
    entityId: packetId,
    action: mergedResult.success ? "ai.summary.completed" : "ai.summary.failed",
    metadata: {
      dealId,
      hasSummary: !!mergedResult.narrativeSummary,
      questionCount: mergedResult.followUpQuestions.length,
      failureReason: mergedResult.failureReason,
    },
  });
}

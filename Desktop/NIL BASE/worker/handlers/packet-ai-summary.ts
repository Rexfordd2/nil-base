/**
 * Worker handler for "packet.ai-summary" jobs.
 *
 * Delivery is at-least-once. An atomic WorkerJobClaim plus persisting the
 * summary, setting summaryAiGenerated, completing the claim, and writing the
 * completed audit in one transaction prevents duplicate summaries. LLM calls
 * may still run more than once after a crash and are not idempotent.
 */
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/database";
import {
  claimWorkerJob,
  completeWorkerJob,
  failWorkerJob,
  WORKER_CLAIM_JOBS,
} from "@/lib/jobs/worker-claim";
import {
  buildAiContextForDeal,
  buildAiContextForPacket,
  draftPacketSummary,
  suggestIncompleteSubmissionQuestions,
  persistPacketSummaryResults,
} from "@/modules/ai-assist/service";
import { appendTransactionalAudit, SYSTEM_ACTORS, writeStrictAudit } from "@/modules/audit/transactional";

const packetAiSummaryPayloadSchema = z.object({
  packetId: z.string().uuid(),
  dealId: z.string().uuid(),
  orgId: z.string().uuid(),
});

type PacketAiSummaryPayload = z.infer<typeof packetAiSummaryPayloadSchema>;

async function writeSummaryAudit(
  orgId: string,
  packetId: string,
  action: string,
  metadata: Prisma.InputJsonObject,
): Promise<void> {
  await writeStrictAudit({
    orgId,
    actor: { kind: "system", name: SYSTEM_ACTORS.PACKET_AI_SUMMARY_WORKER },
    entityType: "Packet",
    entityId: packetId,
    action,
    metadata,
  });
}

async function acknowledgeCompletedSummary(input: {
  orgId: string;
  packetId: string;
  dealId: string;
  claimId: string;
}): Promise<void> {
  await db.$transaction(async (tx) => {
    await completeWorkerJob(tx, input.claimId);
    const existing = await tx.auditEvent.count({
      where: {
        organizationId: input.orgId,
        entityId: input.packetId,
        action: "ai.summary.completed",
      },
    });
    if (existing > 0) return;
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "system", name: SYSTEM_ACTORS.PACKET_AI_SUMMARY_WORKER },
      entityType: "Packet",
      entityId: input.packetId,
      action: "ai.summary.completed",
      metadata: { dealId: input.dealId, recovered: true },
    });
  });
}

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

  const packet = await db.packet.findFirst({
    where: { id: packetId, organizationId: orgId },
    select: { id: true, summaryAiGenerated: true },
  });

  if (!packet) {
    await writeSummaryAudit(orgId, packetId, "ai.summary.failed", {
      reason: "Packet context not found",
      dealId,
    });
    return;
  }

  const claim = await claimWorkerJob({
    organizationId: orgId,
    jobName: WORKER_CLAIM_JOBS.PACKET_AI_SUMMARY,
    entityId: packetId,
  });
  if (claim.outcome === "busy" || claim.outcome === "already_done") {
    return;
  }

  if (packet.summaryAiGenerated) {
    await acknowledgeCompletedSummary({
      orgId,
      packetId,
      dealId,
      claimId: claim.claimId,
    });
    return;
  }

  await writeSummaryAudit(orgId, packetId, "ai.summary.started", {
    dealId,
    jobType: "PACKET_SUMMARY",
  });

  const failClaim = async (reason: string) => {
    await failWorkerJob(claim.claimId, reason);
  };

  const [packetContext, dealContext] = await Promise.all([
    buildAiContextForPacket(orgId, packetId),
    buildAiContextForDeal(orgId, dealId),
  ]);

  if (!packetContext) {
    await failClaim("Packet context not found");
    await writeSummaryAudit(orgId, packetId, "ai.summary.failed", {
      reason: "Packet context not found",
      dealId,
    });
    return;
  }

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

  try {
    await db.$transaction(async (tx) => {
      await persistPacketSummaryResults(
        {
          orgId,
          dealId,
          packetId,
          result: mergedResult,
          inputContext: packetContext,
        },
        tx,
      );
      await completeWorkerJob(tx, claim.claimId);
      const completedAction = mergedResult.success ? "ai.summary.completed" : "ai.summary.failed";
      const existing = await tx.auditEvent.count({
        where: { organizationId: orgId, entityId: packetId, action: completedAction },
      });
      if (existing === 0) {
        await appendTransactionalAudit(tx, {
          orgId,
          actor: { kind: "system", name: SYSTEM_ACTORS.PACKET_AI_SUMMARY_WORKER },
          entityType: "Packet",
          entityId: packetId,
          action: completedAction,
          metadata: {
            dealId,
            hasSummary: !!mergedResult.narrativeSummary,
            questionCount: mergedResult.followUpQuestions.length,
            failureReason: mergedResult.failureReason,
          },
        });
      }
    });
  } catch (err) {
    await failClaim(err instanceof Error ? err.message : String(err));
    throw err;
  }
}

/**
 * Worker handler for "document.extract" jobs.
 *
 * Delivery is at-least-once. An atomic WorkerJobClaim (unique org/job/entity)
 * plus persisting extraction results, claim completion, and the completed
 * audit in one transaction prevents conflicting results and duplicate
 * completion records. S3 downloads and LLM calls may still run more than
 * once after a crash and are not idempotent.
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
import { generateDownloadUrl } from "@/lib/storage";
import {
  buildAiContextForDeal,
  extractDocumentTerms,
  extractDocumentClauses,
  persistDocumentExtractionResults,
} from "@/modules/ai-assist/service";
import { updateDocumentExtractionStatus } from "@/modules/ai-assist/queries";
import { appendTransactionalAudit, SYSTEM_ACTORS, writeStrictAudit } from "@/modules/audit/transactional";

/** Maximum number of bytes to load into memory from a document download.
 * Prevents worker OOM from unexpectedly large files. */
const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024; // 2 MB

const documentExtractPayloadSchema = z.object({
  documentId: z.string().uuid(),
  dealId: z.string().uuid(),
  orgId: z.string().uuid(),
});

type DocumentExtractPayload = z.infer<typeof documentExtractPayloadSchema>;

async function writeExtractAudit(
  orgId: string,
  documentId: string,
  action: string,
  metadata: Prisma.InputJsonObject,
): Promise<void> {
  await writeStrictAudit({
    orgId,
    actor: { kind: "system", name: SYSTEM_ACTORS.DOCUMENT_EXTRACT_WORKER },
    entityType: "Document",
    entityId: documentId,
    action,
    metadata,
  });
}

async function acknowledgeCompletedExtraction(input: {
  orgId: string;
  documentId: string;
  dealId: string;
  claimId: string;
}): Promise<void> {
  await db.$transaction(async (tx) => {
    await completeWorkerJob(tx, input.claimId);
    const existing = await tx.auditEvent.count({
      where: {
        organizationId: input.orgId,
        entityId: input.documentId,
        action: "ai.extraction.completed",
      },
    });
    if (existing > 0) return;
    await appendTransactionalAudit(tx, {
      orgId: input.orgId,
      actor: { kind: "system", name: SYSTEM_ACTORS.DOCUMENT_EXTRACT_WORKER },
      entityType: "Document",
      entityId: input.documentId,
      action: "ai.extraction.completed",
      metadata: { dealId: input.dealId, recovered: true },
    });
  });
}

export async function handleDocumentExtract(
  job: { data: unknown },
): Promise<void> {
  const parsed = documentExtractPayloadSchema.safeParse(job.data);
  if (!parsed.success) {
    console.error(
      "[document-extract] invalid job payload",
      JSON.stringify(parsed.error.flatten()),
    );
    return;
  }
  const { documentId, dealId, orgId } = parsed.data satisfies DocumentExtractPayload;

  const doc = await db.document.findFirst({
    where: { id: documentId, organizationId: orgId },
    select: {
      id: true,
      storageKey: true,
      mimeType: true,
      filename: true,
      dealId: true,
      extractionStatus: true,
    },
  });

  if (!doc) {
    await writeExtractAudit(orgId, documentId, "ai.extraction.failed", {
      reason: "Document not found",
      dealId,
    });
    return;
  }

  const claim = await claimWorkerJob({
    organizationId: orgId,
    jobName: WORKER_CLAIM_JOBS.DOCUMENT_EXTRACT,
    entityId: documentId,
  });
  if (claim.outcome === "busy" || claim.outcome === "already_done") {
    return;
  }

  if (doc.extractionStatus === "DONE") {
    await acknowledgeCompletedExtraction({
      orgId,
      documentId,
      dealId,
      claimId: claim.claimId,
    });
    return;
  }

  await writeExtractAudit(orgId, documentId, "ai.extraction.started", {
    dealId,
    jobType: "DOCUMENT_EXTRACTION",
  });

  const failClaim = async (reason: string) => {
    await failWorkerJob(claim.claimId, reason);
  };

  if (doc.dealId !== dealId) {
    const reason = "Document dealId mismatch — payload may be stale";
    await failClaim(reason);
    await writeExtractAudit(orgId, documentId, "ai.extraction.failed", {
      reason,
      payloadDealId: dealId,
      documentDealId: doc.dealId ?? null,
    });
    return;
  }

  let documentText = "";
  try {
    const signedUrl = await generateDownloadUrl(doc.storageKey);
    const response = await fetch(signedUrl);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} downloading document`);
    }
    const mime = doc.mimeType.toLowerCase();
    if (mime.startsWith("text/") || mime === "application/json") {
      const contentLength = response.headers.get("content-length");
      const clBytes = contentLength ? parseInt(contentLength, 10) : null;
      if (clBytes !== null && clBytes > MAX_DOCUMENT_BYTES) {
        throw new Error(
          `Document size ${clBytes} bytes exceeds worker limit of ${MAX_DOCUMENT_BYTES} bytes`,
        );
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > MAX_DOCUMENT_BYTES) {
        throw new Error(
          `Document download size ${buffer.byteLength} bytes exceeds worker limit of ${MAX_DOCUMENT_BYTES} bytes`,
        );
      }
      documentText = new TextDecoder().decode(buffer);
    } else {
      await updateDocumentExtractionStatus(documentId, orgId, "FAILED");
      await failClaim(`Unsupported MIME type: ${doc.mimeType}`);
      await writeExtractAudit(orgId, documentId, "ai.extraction.failed", {
        reason: `Unsupported MIME type: ${doc.mimeType}`,
        dealId,
      });
      return;
    }
  } catch (err) {
    const reason = String(err);
    await updateDocumentExtractionStatus(documentId, orgId, "FAILED");
    await failClaim(reason);
    await writeExtractAudit(orgId, documentId, "ai.extraction.failed", {
      reason,
      dealId,
    });
    return;
  }

  if (!documentText.trim()) {
    await updateDocumentExtractionStatus(documentId, orgId, "FAILED");
    await failClaim("Empty document text");
    await writeExtractAudit(orgId, documentId, "ai.extraction.failed", {
      reason: "Empty document text",
      dealId,
    });
    return;
  }

  const context = await buildAiContextForDeal(orgId, dealId);
  if (!context) {
    await updateDocumentExtractionStatus(documentId, orgId, "FAILED");
    await failClaim("Deal context not found");
    await writeExtractAudit(orgId, documentId, "ai.extraction.failed", {
      reason: "Deal context not found",
      dealId,
    });
    return;
  }

  const [termsResult, clausesResult] = await Promise.all([
    extractDocumentTerms({ documentId, dealId, orgId, documentText, context }),
    extractDocumentClauses({ documentId, dealId, orgId, documentText, context }),
  ]);

  const bothFailed = !termsResult.success && !clausesResult.success;
  const mergedResult = {
    success: termsResult.success || clausesResult.success,
    ...(bothFailed
      ? { failureReason: `Terms: ${termsResult.failureReason ?? "failed"}; Clauses: ${clausesResult.failureReason ?? "failed"}` }
      : {}),
    keyTerms: termsResult.keyTerms,
    clauses: clausesResult.clauses,
    redFlags: clausesResult.redFlags,
    modelId: termsResult.modelId || clausesResult.modelId,
    latencyMs: Math.max(termsResult.latencyMs, clausesResult.latencyMs),
  };

  try {
    await db.$transaction(async (tx) => {
      await persistDocumentExtractionResults(
        {
          orgId,
          documentId,
          dealId,
          result: mergedResult,
          inputContext: context,
        },
        tx,
      );
      await completeWorkerJob(tx, claim.claimId);
      const completedAction = mergedResult.success
        ? "ai.extraction.completed"
        : "ai.extraction.failed";
      const existing = await tx.auditEvent.count({
        where: { organizationId: orgId, entityId: documentId, action: completedAction },
      });
      if (existing === 0) {
        await appendTransactionalAudit(tx, {
          orgId,
          actor: { kind: "system", name: SYSTEM_ACTORS.DOCUMENT_EXTRACT_WORKER },
          entityType: "Document",
          entityId: documentId,
          action: completedAction,
          metadata: {
            dealId,
            keyTermCount: mergedResult.keyTerms.length,
            clauseCount: mergedResult.clauses.length,
            redFlagCount: mergedResult.redFlags.length,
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

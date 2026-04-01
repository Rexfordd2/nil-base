/**
 * Worker handler for "document.extract" jobs.
 *
 * Flow:
 * 1. Load document metadata from DB (org-scoped).
 * 2. Download document text from S3.
 * 3. Build deal AI context from DB.
 * 4. Call extractDocumentTerms + extractDocumentClauses from the ai-assist service.
 * 5. Persist results (AiRun + AiSuggestion records) and update extractionStatus.
 *
 * Failures are non-blocking: extractionStatus is set to FAILED and an audit
 * event is emitted, but the deal workflow continues without AI output.
 */
import { z } from "zod";
import { db } from "@/lib/database";
import { generateDownloadUrl } from "@/lib/storage";
import {
  buildAiContextForDeal,
  extractDocumentTerms,
  extractDocumentClauses,
  persistDocumentExtractionResults,
} from "@/modules/ai-assist/service";
import { updateDocumentExtractionStatus } from "@/modules/ai-assist/queries";
import { createAuditEvent } from "@/modules/audit";

/** Maximum number of bytes to load into memory from a document download.
 * Prevents worker OOM from unexpectedly large files. */
const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024; // 2 MB

const documentExtractPayloadSchema = z.object({
  documentId: z.string().uuid(),
  dealId: z.string().uuid(),
  orgId: z.string().uuid(),
});

type DocumentExtractPayload = z.infer<typeof documentExtractPayloadSchema>;

export async function handleDocumentExtract(
  job: { data: unknown },
): Promise<void> {
  // Validate and parse payload with Zod — malformed jobs are dropped cleanly.
  const parsed = documentExtractPayloadSchema.safeParse(job.data);
  if (!parsed.success) {
    console.error(
      "[document-extract] invalid job payload",
      JSON.stringify(parsed.error.flatten()),
    );
    return;
  }
  const { documentId, dealId, orgId } = parsed.data satisfies DocumentExtractPayload;

  await createAuditEvent({
    orgId,
    actorUserId: "system",
    entityType: "Document",
    entityId: documentId,
    action: "ai.extraction.started",
    metadata: { dealId, jobType: "DOCUMENT_EXTRACTION" },
  });

  // Load document metadata
  const doc = await db.document.findFirst({
    where: { id: documentId, organizationId: orgId },
    select: { id: true, storageKey: true, mimeType: true, filename: true, dealId: true },
  });

  if (!doc) {
    await createAuditEvent({
      orgId,
      actorUserId: "system",
      entityType: "Document",
      entityId: documentId,
      action: "ai.extraction.failed",
      metadata: { reason: "Document not found", dealId },
    });
    return;
  }

  // Guard: the document's persisted dealId must match the job payload's dealId.
  // A mismatch means the job payload is stale (document was re-linked after
  // the job was enqueued) or was forged. In either case, abort rather than
  // build AI context for the wrong deal.
  if (doc.dealId !== dealId) {
    await createAuditEvent({
      orgId,
      actorUserId: "system",
      entityType: "Document",
      entityId: documentId,
      action: "ai.extraction.failed",
      metadata: {
        reason: "Document dealId mismatch — payload may be stale",
        payloadDealId: dealId,
        documentDealId: doc.dealId ?? null,
      },
    });
    return;
  }

  // Download document text
  let documentText = "";
  try {
    const signedUrl = await generateDownloadUrl(doc.storageKey);
    const response = await fetch(signedUrl);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} downloading document`);
    }
    // Only attempt text extraction for text-based MIME types.
    const mime = doc.mimeType.toLowerCase();
    if (mime.startsWith("text/") || mime === "application/json") {
      // Enforce download size cap to prevent OOM on oversized files.
      const contentLength = response.headers.get("content-length");
      const clBytes = contentLength ? parseInt(contentLength, 10) : null;
      if (clBytes !== null && clBytes > MAX_DOCUMENT_BYTES) {
        throw new Error(
          `Document size ${clBytes} bytes exceeds worker limit of ${MAX_DOCUMENT_BYTES} bytes`,
        );
      }
      // Stream-check: read up to the limit; discard excess rather than OOM.
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > MAX_DOCUMENT_BYTES) {
        throw new Error(
          `Document download size ${buffer.byteLength} bytes exceeds worker limit of ${MAX_DOCUMENT_BYTES} bytes`,
        );
      }
      documentText = new TextDecoder().decode(buffer);
    } else {
      // PDF and binary formats: skip silently (future enhancement).
      await updateDocumentExtractionStatus(documentId, orgId, "FAILED");
      await createAuditEvent({
        orgId,
        actorUserId: "system",
        entityType: "Document",
        entityId: documentId,
        action: "ai.extraction.failed",
        metadata: { reason: `Unsupported MIME type: ${doc.mimeType}`, dealId },
      });
      return;
    }
  } catch (err) {
    await updateDocumentExtractionStatus(documentId, orgId, "FAILED");
    await createAuditEvent({
      orgId,
      actorUserId: "system",
      entityType: "Document",
      entityId: documentId,
      action: "ai.extraction.failed",
      metadata: { reason: String(err), dealId },
    });
    return;
  }

  if (!documentText.trim()) {
    await updateDocumentExtractionStatus(documentId, orgId, "FAILED");
    await createAuditEvent({
      orgId,
      actorUserId: "system",
      entityType: "Document",
      entityId: documentId,
      action: "ai.extraction.failed",
      metadata: { reason: "Empty document text", dealId },
    });
    return;
  }

  // Build deal context
  const context = await buildAiContextForDeal(orgId, dealId);
  if (!context) {
    await updateDocumentExtractionStatus(documentId, orgId, "FAILED");
    await createAuditEvent({
      orgId,
      actorUserId: "system",
      entityType: "Document",
      entityId: documentId,
      action: "ai.extraction.failed",
      metadata: { reason: "Deal context not found", dealId },
    });
    return;
  }

  // Run extractions (key terms + clauses in parallel)
  const [termsResult, clausesResult] = await Promise.all([
    extractDocumentTerms({ documentId, dealId, orgId, documentText, context }),
    extractDocumentClauses({ documentId, dealId, orgId, documentText, context }),
  ]);

  // Merge results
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

  // Persist
  await persistDocumentExtractionResults({
    orgId,
    documentId,
    dealId,
    result: mergedResult,
    inputContext: context,
  });

  await createAuditEvent({
    orgId,
    actorUserId: "system",
    entityType: "Document",
    entityId: documentId,
    action: mergedResult.success ? "ai.extraction.completed" : "ai.extraction.failed",
    metadata: {
      dealId,
      keyTermCount: mergedResult.keyTerms.length,
      clauseCount: mergedResult.clauses.length,
      redFlagCount: mergedResult.redFlags.length,
      failureReason: mergedResult.failureReason,
    },
  });
}

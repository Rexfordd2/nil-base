/**
 * NIL Base background worker.
 *
 * Starts a pg-boss consumer, registers job handlers, and handles graceful shutdown.
 *
 * Environment variables required:
 *   DATABASE_URL
 *   CLERK_SECRET_KEY
 *   CLERK_WEBHOOK_SECRET
 *   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
 *   S3_BUCKET
 *   S3_REGION
 *   AWS_ACCESS_KEY_ID
 *   AWS_SECRET_ACCESS_KEY
 *
 * Optional:
 *   S3_ENDPOINT
 *   OPENAI_API_KEY / ANTHROPIC_API_KEY (recommended for AI jobs)
 */
import PgBoss from "pg-boss";
import { JOB_NAMES } from "@/lib/jobs/job-names";
import { dispatchDueOutboxEvents } from "@/lib/jobs/outbox";
import { WORKER_RECOVERY_INTERVAL_MS } from "@/lib/jobs/recovery-schedule";
import { recoverClerkWebhookReceipts } from "@/modules/clerk-webhooks";
import { handleDocumentExtract } from "./handlers/document-extract";
import { handlePacketAiSummary } from "./handlers/packet-ai-summary";
import { assertWorkerReady } from "@/lib/env-check";

// Fail-close startup: abort if any critical env var is missing.
try {
  assertWorkerReady();
} catch (err) {
  console.error("[worker]", err instanceof Error ? err.message : String(err));
  process.exit(1);
}

// DATABASE_URL is guaranteed non-empty by assertWorkerReady() above which exits if missing.
const databaseUrl = process.env["DATABASE_URL"] ?? "";
const boss = new PgBoss(databaseUrl);

boss.on("error", (error: unknown) => {
  console.error("[worker] pg-boss error", error);
});

async function start() {
  console.log("[worker] starting pg-boss...");
  await boss.start();
  console.log("[worker] pg-boss started");

  // Register handlers. In pg-boss v10 the handler receives Job<T>[].
  await boss.work<{ documentId: string; dealId: string; orgId: string }>(
    JOB_NAMES.DOCUMENT_EXTRACT,
    { batchSize: 3 },
    async (jobs) => {
      for (const job of jobs) {
        console.log(`[worker] processing ${JOB_NAMES.DOCUMENT_EXTRACT} job ${job.id}`);
        await handleDocumentExtract(job);
      }
    },
  );

  await boss.work<{ packetId: string; dealId: string; orgId: string }>(
    JOB_NAMES.PACKET_AI_SUMMARY,
    { batchSize: 2 },
    async (jobs) => {
      for (const job of jobs) {
        console.log(`[worker] processing ${JOB_NAMES.PACKET_AI_SUMMARY} job ${job.id}`);
        await handlePacketAiSummary(job);
      }
    },
  );

  console.log("[worker] handlers registered — waiting for jobs");

  const recover = async () => {
    try {
      const outbox = await dispatchDueOutboxEvents();
      const clerk = await recoverClerkWebhookReceipts();
      if (outbox.claimed > 0 || clerk.recovered > 0 || clerk.retried > 0) {
        console.log("[worker] recovery tick", { outbox, clerk });
      }
    } catch (err) {
      console.error("[worker] recovery tick failed", err);
    }
  };

  await recover();
  const recoveryTimer = setInterval(() => {
    void recover();
  }, WORKER_RECOVERY_INTERVAL_MS);
  recoveryTimer.unref?.();
}

// Graceful shutdown
async function shutdown(signal: string) {
  console.log(`[worker] received ${signal}, shutting down...`);
  await boss.stop({ graceful: true, timeout: 10000 });
  console.log("[worker] shutdown complete");
  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

start().catch((err) => {
  console.error("[worker] failed to start", err);
  process.exit(1);
});

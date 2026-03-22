/**
 * NIL Base background worker.
 *
 * This is the entry point for the pg-boss worker process.
 * It runs as a separate process from the Next.js web server.
 *
 * Start locally: npm run worker
 * Deploy: separate Railway service pointing at this file via tsx.
 *
 * Security rules:
 * - This process has access to DATABASE_URL, S3_*, and AI API keys.
 * - It does NOT have access to CLERK_SECRET_KEY or user session tokens.
 * - Worker DB role should have read/write but NO DDL privileges in production.
 *
 * Job types registered here must match JOB_NAMES in @/lib/jobs/job-names.ts.
 *
 * TODO (Phase 1 / step 1.7): implement pg-boss client, connect, and register handlers.
 */

import { logger } from "../src/lib/observability/logger";

async function startWorker() {
  logger.info("NIL Base worker starting", { pid: process.pid });

  // TODO (Phase 1 / step 1.7):
  // 1. Instantiate pg-boss with DATABASE_URL
  // 2. Call boss.start()
  // 3. Register job handlers from worker/handlers/
  // 4. Set up graceful shutdown on SIGTERM / SIGINT

  logger.info("Worker started — no job handlers registered yet (Phase 1 / step 1.7)");

  // Keep the process alive until shutdown signal.
  process.on("SIGTERM", () => {
    logger.info("Worker shutting down (SIGTERM)");
    process.exit(0);
  });

  process.on("SIGINT", () => {
    logger.info("Worker shutting down (SIGINT)");
    process.exit(0);
  });
}

startWorker().catch((err: unknown) => {
  logger.error("Worker failed to start", { error: String(err) });
  process.exit(1);
});

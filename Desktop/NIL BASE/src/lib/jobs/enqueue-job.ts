/**
 * enqueueJob — enqueues a background job into pg-boss.
 *
 * Returns the job ID assigned by pg-boss.
 *
 * TODO (Phase 1 / step 1.7): implement with pg-boss client.
 * The client should be initialised once in the web process on startup
 * and stored similarly to the Prisma singleton.
 */
import type { JobName } from "./job-names";

export async function enqueueJob(
  _name: JobName,
  _data: Record<string, unknown>,
  _options?: { retryLimit?: number; startAfter?: Date },
): Promise<string> {
  throw new Error("enqueueJob is not yet implemented — Phase 1 / step 1.7");
}

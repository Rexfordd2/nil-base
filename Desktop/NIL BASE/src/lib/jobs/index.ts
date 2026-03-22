/**
 * Jobs adapter — pg-boss client and job enqueue helpers.
 *
 * Rules:
 * - Business modules MUST NOT import pg-boss directly.
 *   They call enqueue helpers from this adapter only.
 * - UI components MUST NOT call any function from this adapter.
 *   Only server actions, route handlers, and domain service functions may enqueue jobs.
 * - Job names are typed constants — no magic strings.
 *
 * The async boundary between the web process and the worker process is
 * exclusively through the pgboss schema in PostgreSQL (see ADR-002).
 *
 * TODO (Phase 1 / step 1.7): implement once the worker bootstrap is in place.
 */
export { JOB_NAMES } from "./job-names";
export { enqueueJob } from "./enqueue-job";

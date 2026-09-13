/** Worker recovery tick: outbox dispatch + Clerk receipt resume. */
export const WORKER_RECOVERY_INTERVAL_MS = 5_000;

/** Outbox lease while enqueue is in flight. Expired DISPATCHING rows are reclaimed. */
export const OUTBOX_LEASE_MS = 30_000;

/** Worker job claim lease while extraction/summary I/O is in flight. */
export const WORKER_JOB_LEASE_MS = 30_000;

export const OUTBOX_MAX_ATTEMPTS = 8;
export const OUTBOX_MAX_BACKOFF_MS = 30 * 60_000;

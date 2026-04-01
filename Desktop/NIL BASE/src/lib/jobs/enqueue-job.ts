import type { JobName } from "./job-names";
import { getBoss } from "./pg-boss-client";

export interface EnqueueOptions {
  retryLimit?: number;
  startAfter?: Date;
}

export async function enqueueJob(
  name: JobName,
  data: Record<string, unknown>,
  options?: EnqueueOptions,
): Promise<string> {
  const boss = await getBoss();
  const jobId = await boss.send(name, data, {
    retryLimit: options?.retryLimit ?? 3,
    ...(options?.startAfter ? { startAfter: options.startAfter } : {}),
  });
  return jobId ?? "unknown";
}

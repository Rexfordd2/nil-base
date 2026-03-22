/**
 * portal — public service functions.
 * Athlete portal views are strictly read-only on deals; task completion is the only write.
 * TODO (Phase 3 / step 3.2): implement.
 */
import type { PortalTaskSummary } from "./types";

export async function listPendingTasksForAthlete(
  _athleteUserId: string,
  _orgId: string,
): Promise<PortalTaskSummary[]> {
  throw new Error("listPendingTasksForAthlete not implemented — Phase 3 / step 3.2");
}

export async function completeTask(
  _taskId: string,
  _athleteUserId: string,
  _orgId: string,
  _documentId?: string,
): Promise<void> {
  throw new Error("completeTask not implemented — Phase 3 / step 3.2");
}

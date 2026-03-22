/**
 * portal — public module entrypoint.
 * Other modules import ONLY from this file.
 */
export {
  createMissingItemTask,
  listAthleteTasks,
  listSubmittedEvidenceForDeal,
  getAthletePortalContext,
  submitMissingItemEvidence,
  approveAthleteAction,
  rejectAthleteSubmission,
  markTaskSatisfied,
  // Legacy compat
  listPendingTasksForAthlete,
  completeTask,
} from "./service";
export type {
  PortalTaskRecord,
  PortalTaskSummary,
  AthletePortalContext,
  CreateMissingItemTaskInput,
  EvidenceSubmission,
  PortalTaskStatus,
  PortalTaskType,
} from "./types";

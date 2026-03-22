/**
 * portal — public module entrypoint.
 * Other modules import ONLY from this file.
 */
export { listPendingTasksForAthlete, completeTask } from "./service";
export type { PortalTaskSummary, AthletePortalContext } from "./types";

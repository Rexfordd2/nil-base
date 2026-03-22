/**
 * PRIVATE — do not import from outside this module.
 * Athlete portal queries are scoped to the athlete's own records ONLY.
 * TODO (Phase 3 / step 3.2): implement.
 */
import { db } from "@/lib/database";

export async function findPendingTasksForAthlete(_athleteUserId: string, _orgId: string) {
  void db;
  throw new Error("findPendingTasksForAthlete not implemented — Phase 3 / step 3.2");
}

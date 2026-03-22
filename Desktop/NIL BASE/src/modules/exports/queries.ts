/**
 * PRIVATE — do not import from outside this module.
 * Every query MUST include orgId in the WHERE clause.
 * TODO (Phase 2 / step 2.3): implement.
 */
import { db } from "@/lib/database";

export async function findExportArtifactById(_id: string, _orgId: string) {
  void db;
  throw new Error("findExportArtifactById not implemented — Phase 2 / step 2.3");
}

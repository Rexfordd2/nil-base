/**
 * exports — public service functions.
 * TODO (Phase 2 / step 2.3): implement.
 */
import type { RequestExportInput, ExportArtifactSummary } from "./types";

export async function requestExport(_input: RequestExportInput): Promise<ExportArtifactSummary> {
  throw new Error("requestExport not implemented — Phase 2 / step 2.3");
}

export async function getExportStatus(_artifactId: string, _orgId: string): Promise<ExportArtifactSummary | null> {
  throw new Error("getExportStatus not implemented — Phase 2 / step 2.3");
}

export async function generateDownloadUrl(_artifactId: string, _orgId: string): Promise<string> {
  throw new Error("generateDownloadUrl not implemented — Phase 2 / step 2.3");
}

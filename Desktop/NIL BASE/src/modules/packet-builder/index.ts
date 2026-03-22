/**
 * packet-builder — public module entrypoint.
 * Other modules import ONLY from this file, never from:
 *   service.ts, queries.ts, validators.ts, or types.ts directly.
 */
export {
  generatePacket,
  regeneratePacket,
  getPacketById,
  getLatestPacketForDeal,
  listPacketsForDeal,
  buildPacketSummary,
  buildEvidenceChecklist,
  buildPacketManifest,
  canGeneratePacket,
  markPacketExported,
  hasPacketForDeal,
  /** @deprecated */ getLatestPacket,
} from "./service";

export type {
  PacketRecord,
  PacketSummary,
  PacketSummaryJson,
  EvidenceChecklist,
  EvidenceChecklistItem,
  PacketManifest,
  ManifestDocumentEntry,
  CanGenerateResult,
  GeneratePacketInput,
  GetPacketInput,
  ListPacketsInput,
  MarkPacketExportedInput,
} from "./types";

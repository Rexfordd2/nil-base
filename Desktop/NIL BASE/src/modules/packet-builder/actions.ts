"use server";

/**
 * packet-builder — server actions.
 *
 * Each action wraps a service call and returns a typed result shape with
 * either `data` (success) or `error` (failure message). Pages should never
 * call service functions directly — use these actions.
 *
 * Authorization is enforced inside the service layer via requireOrgAccess.
 * Do not add ad hoc permission checks here.
 */
import {
  generatePacket,
  regeneratePacket,
  getLatestPacketForDeal,
  listPacketsForDeal,
  markPacketExported,
  canGeneratePacket,
} from "./service";
import type { PacketRecord, CanGenerateResult } from "./types";

type ActionResult<T> =
  | { data: T; error: null }
  | { data: null; error: string };

export async function generatePacketAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<PacketRecord>> {
  try {
    const packet = await generatePacket({ orgId, dealId });
    return { data: packet, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Failed to generate packet.",
    };
  }
}

export async function regeneratePacketAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<PacketRecord>> {
  try {
    const packet = await regeneratePacket({ orgId, dealId });
    return { data: packet, error: null };
  } catch (err) {
    return {
      data: null,
      error:
        err instanceof Error ? err.message : "Failed to regenerate packet.",
    };
  }
}

export async function getLatestPacketAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<PacketRecord | null>> {
  try {
    const packet = await getLatestPacketForDeal(orgId, dealId);
    return { data: packet, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Failed to load packet.",
    };
  }
}

export async function listPacketsAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<PacketRecord[]>> {
  try {
    const packets = await listPacketsForDeal({ orgId, dealId });
    return { data: packets, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Failed to list packets.",
    };
  }
}

export async function markPacketExportedAction(
  orgId: string,
  packetId: string,
): Promise<ActionResult<void>> {
  try {
    await markPacketExported({ orgId, packetId });
    return { data: undefined, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Failed to mark packet exported.",
    };
  }
}

export async function checkCanGeneratePacketAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<CanGenerateResult>> {
  try {
    const result = await canGeneratePacket(orgId, dealId);
    return { data: result, error: null };
  } catch (err) {
    return {
      data: null,
      error:
        err instanceof Error ? err.message : "Failed to check packet eligibility.",
    };
  }
}

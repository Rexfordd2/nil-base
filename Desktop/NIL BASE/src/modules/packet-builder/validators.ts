import { z } from "zod";

export const generatePacketSchema = z.object({
  dealId: z.string().uuid(),
});

export const getPacketSchema = z.object({
  packetId: z.string().uuid(),
});

export const listPacketsSchema = z.object({
  dealId: z.string().uuid(),
});

export const markPacketExportedSchema = z.object({
  packetId: z.string().uuid(),
});

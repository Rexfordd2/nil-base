import { z } from "zod";

export const requestExportSchema = z.object({
  type: z.enum(["PACKET_PDF", "AUDIT_CSV", "RECORD_CSV"]),
  packetId: z.string().uuid().optional(),
  dealId: z.string().uuid().optional(),
  athleteId: z.string().uuid().optional(),
});

export const getExportSchema = z.object({
  exportId: z.string().uuid(),
});

export const listExportsSchema = z.object({
  packetId: z.string().uuid().optional(),
  dealId: z.string().uuid().optional(),
});

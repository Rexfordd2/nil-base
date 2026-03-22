import { z } from "zod";

export const requestExportSchema = z.object({
  type: z.enum(["PACKET_PDF", "AUDIT_CSV", "RECORD_CSV"]),
  linkedEntityType: z.string().optional(),
  linkedEntityId: z.string().cuid().optional(),
});

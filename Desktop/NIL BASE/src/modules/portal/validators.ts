import { z } from "zod";

export const createMissingItemTaskSchema = z.object({
  athleteId: z.string().uuid(),
  dealId: z.string().uuid(),
  packetId: z.string().uuid().optional(),
  type: z.enum(["MISSING_EVIDENCE", "APPROVAL_REQUIRED"]).default("MISSING_EVIDENCE"),
  title: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  checklistCode: z.string().max(100).optional(),
  requestedDocumentLabel: z.string().max(255).optional(),
  requiresApproval: z.boolean().default(false),
  dueDate: z.coerce.date().optional(),
});

export const submitEvidenceSchema = z.object({
  taskId: z.string().uuid(),
  dealId: z.string().uuid(),
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(50 * 1024 * 1024, { message: "File exceeds the 50 MB limit." }),
});

export const approveOrRejectSchema = z.object({
  taskId: z.string().uuid(),
  dealId: z.string().uuid(),
});

export const rejectSubmissionSchema = z.object({
  taskId: z.string().uuid(),
  dealId: z.string().uuid(),
  rejectionReason: z.string().min(1).max(2000),
});

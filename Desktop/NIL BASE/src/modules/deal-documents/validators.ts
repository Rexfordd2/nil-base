import { z } from "zod";

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "image/jpeg",
  "image/png",
];

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export const ALLOWED_MIME_TYPES_LIST = ALLOWED_MIME_TYPES;

export const requestUploadUrlSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.string().refine((v) => ALLOWED_MIME_TYPES.includes(v), {
    message: "File type not allowed. Accepted types: PDF, Word, plain text, JPEG, PNG.",
  }),
  sizeBytes: z.number().int().positive().max(MAX_FILE_SIZE_BYTES, {
    message: "File exceeds the 50 MB limit.",
  }),
  linkedEntityType: z.enum(["ATHLETE", "DEAL", "PACKET"]),
  linkedEntityId: z.string().uuid(),
  athleteId: z.string().uuid().optional(),
  dealId: z.string().uuid().optional(),
});

export const linkDocumentSchema = z.object({
  documentId: z.string().uuid(),
  dealId: z.string().uuid(),
});

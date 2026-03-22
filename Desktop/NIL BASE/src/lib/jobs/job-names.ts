/**
 * Typed constants for every background job name.
 * Using this enum prevents magic strings in job enqueue and handler registration.
 *
 * Always add a new entry here before implementing a new job type.
 */
export const JOB_NAMES = {
  DOCUMENT_EXTRACT: "document.extract",
  PACKET_GENERATE_PDF: "packet.generate-pdf",
  EXPORT_GENERATE_CSV: "export.generate-csv",
  EXPORT_GENERATE_PDF: "export.generate-pdf",
  NOTIFICATION_SEND_EMAIL: "notification.send-email",
} as const;

export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];

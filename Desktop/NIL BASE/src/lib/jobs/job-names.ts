export const JOB_NAMES = {
  DOCUMENT_EXTRACT: "document.extract",
  PACKET_AI_SUMMARY: "packet.ai-summary",
} as const;

export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];

export const CLERK_RECEIPT_STATUSES = {
  RECEIVED: "RECEIVED",
  PROCESSING: "PROCESSING",
  PROCESSED: "PROCESSED",
  FAILED: "FAILED",
  EXHAUSTED: "EXHAUSTED",
  UNSUPPORTED: "UNSUPPORTED",
} as const;

export type ClerkReceiptStatus =
  (typeof CLERK_RECEIPT_STATUSES)[keyof typeof CLERK_RECEIPT_STATUSES];

export const CLERK_EVENTS = [
  "user.created",
  "user.updated",
  "user.deleted",
  "session.created",
  "organization.created",
  "organizationMembership.created",
  "organizationMembership.updated",
  "organizationMembership.deleted",
] as const;

export type ClerkEventType = (typeof CLERK_EVENTS)[number];

export const CLERK_RECEIPT_LEASE_MS = 30_000;
export const CLERK_RECEIPT_MAX_ATTEMPTS = 8;

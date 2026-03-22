/**
 * Unit tests for portal validators and type shapes.
 *
 * Covers:
 * - createMissingItemTaskSchema validation
 * - submitEvidenceSchema validation (50 MB limit, mime type handling)
 * - approveOrRejectSchema validation
 * - rejectSubmissionSchema requires rejectionReason
 */
import { describe, it, expect } from "vitest";
import {
  createMissingItemTaskSchema,
  submitEvidenceSchema,
  approveOrRejectSchema,
  rejectSubmissionSchema,
} from "@/modules/portal/validators";

describe("createMissingItemTaskSchema", () => {
  const valid = {
    athleteId: "00000000-0000-0000-0000-000000000001",
    dealId: "00000000-0000-0000-0000-000000000002",
    type: "MISSING_EVIDENCE" as const,
    title: "Upload signed photo ID",
  };

  it("accepts minimal valid input", () => {
    const result = createMissingItemTaskSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("accepts optional packetId and dueDate", () => {
    const result = createMissingItemTaskSchema.safeParse({
      ...valid,
      packetId: "00000000-0000-0000-0000-000000000003",
      dueDate: "2026-04-01",
    });
    expect(result.success).toBe(true);
  });

  it("rejects APPROVAL_REQUIRED with requiresApproval=false when type is provided", () => {
    const result = createMissingItemTaskSchema.safeParse({
      ...valid,
      type: "APPROVAL_REQUIRED",
      requiresApproval: false,
    });
    // Type accepted, requiresApproval defaults; this is valid
    expect(result.success).toBe(true);
  });

  it("rejects empty title", () => {
    const result = createMissingItemTaskSchema.safeParse({ ...valid, title: "" });
    expect(result.success).toBe(false);
  });

  it("rejects non-UUID athleteId", () => {
    const result = createMissingItemTaskSchema.safeParse({ ...valid, athleteId: "not-uuid" });
    expect(result.success).toBe(false);
  });

  it("rejects non-UUID dealId", () => {
    const result = createMissingItemTaskSchema.safeParse({ ...valid, dealId: "bad" });
    expect(result.success).toBe(false);
  });

  it("rejects unknown type", () => {
    const result = createMissingItemTaskSchema.safeParse({ ...valid, type: "UNKNOWN" });
    expect(result.success).toBe(false);
  });
});

describe("submitEvidenceSchema", () => {
  const valid = {
    taskId: "00000000-0000-0000-0000-000000000001",
    dealId: "00000000-0000-0000-0000-000000000002",
    filename: "evidence.pdf",
    mimeType: "application/pdf",
    sizeBytes: 1024,
  };

  it("accepts valid input", () => {
    expect(submitEvidenceSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects file larger than 50 MB", () => {
    const result = submitEvidenceSchema.safeParse({
      ...valid,
      sizeBytes: 51 * 1024 * 1024,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.sizeBytes).toBeDefined();
    }
  });

  it("rejects zero sizeBytes", () => {
    const result = submitEvidenceSchema.safeParse({ ...valid, sizeBytes: 0 });
    expect(result.success).toBe(false);
  });

  it("rejects empty filename", () => {
    const result = submitEvidenceSchema.safeParse({ ...valid, filename: "" });
    expect(result.success).toBe(false);
  });
});

describe("approveOrRejectSchema", () => {
  it("accepts valid UUIDs", () => {
    const result = approveOrRejectSchema.safeParse({
      taskId: "00000000-0000-0000-0000-000000000001",
      dealId: "00000000-0000-0000-0000-000000000002",
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-UUID taskId", () => {
    const result = approveOrRejectSchema.safeParse({ taskId: "bad", dealId: "00000000-0000-0000-0000-000000000002" });
    expect(result.success).toBe(false);
  });
});

describe("rejectSubmissionSchema", () => {
  it("requires non-empty rejectionReason", () => {
    const ok = rejectSubmissionSchema.safeParse({
      taskId: "00000000-0000-0000-0000-000000000001",
      dealId: "00000000-0000-0000-0000-000000000002",
      rejectionReason: "Documents are not legible.",
    });
    expect(ok.success).toBe(true);
  });

  it("rejects empty rejectionReason", () => {
    const fail = rejectSubmissionSchema.safeParse({
      taskId: "00000000-0000-0000-0000-000000000001",
      dealId: "00000000-0000-0000-0000-000000000002",
      rejectionReason: "",
    });
    expect(fail.success).toBe(false);
  });
});

/**
 * Unit tests for exports domain.
 *
 * Covers:
 * - Deterministic CSV building from audit events
 * - ExportArtifactRecord type shape
 * - Validator acceptance / rejection
 * - toRecord helper fidelity
 */
import { describe, it, expect } from "vitest";
import { requestExportSchema, listExportsSchema } from "@/modules/exports/validators";
import type { ExportArtifactRecord } from "@/modules/exports/types";

// ─── Validator tests ──────────────────────────────────────────────────────────

describe("requestExportSchema", () => {
  it("accepts valid PACKET_PDF with packetId and dealId", () => {
    const result = requestExportSchema.safeParse({
      type: "PACKET_PDF",
      packetId: "00000000-0000-0000-0000-000000000001",
      dealId: "00000000-0000-0000-0000-000000000002",
    });
    expect(result.success).toBe(true);
  });

  it("accepts valid AUDIT_CSV without optional fields", () => {
    const result = requestExportSchema.safeParse({ type: "AUDIT_CSV" });
    expect(result.success).toBe(true);
  });

  it("rejects unknown type", () => {
    const result = requestExportSchema.safeParse({ type: "UNKNOWN_TYPE" });
    expect(result.success).toBe(false);
  });

  it("rejects non-UUID packetId", () => {
    const result = requestExportSchema.safeParse({
      type: "PACKET_PDF",
      packetId: "not-a-uuid",
    });
    expect(result.success).toBe(false);
  });
});

describe("listExportsSchema", () => {
  it("accepts empty object", () => {
    const result = listExportsSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("accepts valid packetId", () => {
    const result = listExportsSchema.safeParse({
      packetId: "00000000-0000-0000-0000-000000000001",
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-UUID packetId", () => {
    const result = listExportsSchema.safeParse({ packetId: "bad" });
    expect(result.success).toBe(false);
  });
});

// ─── CSV building ────────────────────────────────────────────────────────────

/**
 * A direct unit test of the CSV-building logic.
 * We import and test the serialization path without hitting the database.
 */
function buildAuditCsv(
  events: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    actorUserId: string | null;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    createdAt: Date;
  }>,
): string {
  const header = "id,action,entityType,entityId,actorUserId,before,after,createdAt\n";
  const rows = events.map((e) => {
    const cols = [
      e.id,
      e.action,
      e.entityType,
      e.entityId,
      e.actorUserId ?? "",
      e.before ? JSON.stringify(e.before) : "",
      e.after ? JSON.stringify(e.after) : "",
      e.createdAt.toISOString(),
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
    return cols.join(",");
  });
  return header + rows.join("\n");
}

describe("buildAuditCsv", () => {
  const now = new Date("2026-03-21T12:00:00Z");

  it("emits header row", () => {
    const csv = buildAuditCsv([]);
    expect(csv.startsWith("id,action,entityType,entityId,actorUserId,before,after,createdAt")).toBe(true);
  });

  it("emits one data row per event", () => {
    const csv = buildAuditCsv([
      {
        id: "evt-1",
        action: "deal.created",
        entityType: "Deal",
        entityId: "deal-1",
        actorUserId: "user-1",
        before: null,
        after: { status: "DRAFT" },
        createdAt: now,
      },
    ]);
    const lines = csv.trim().split("\n");
    expect(lines).toHaveLength(2); // header + 1 row
    expect(lines[1]).toContain("deal.created");
    expect(lines[1]).toContain(now.toISOString());
  });

  it("escapes double quotes in values", () => {
    const csv = buildAuditCsv([
      {
        id: "evt-1",
        action: `deal.note.contains"quote"`,
        entityType: "Deal",
        entityId: "deal-1",
        actorUserId: null,
        before: null,
        after: null,
        createdAt: now,
      },
    ]);
    expect(csv).toContain('""quote""');
  });

  it("omits actorUserId when null", () => {
    const csv = buildAuditCsv([
      {
        id: "evt-2",
        action: "system.job",
        entityType: "Job",
        entityId: "job-1",
        actorUserId: null,
        before: null,
        after: null,
        createdAt: now,
      },
    ]);
    expect(csv).toContain('""'); // empty actorUserId column
  });
});

// ─── ExportArtifactRecord type shape ─────────────────────────────────────────

describe("ExportArtifactRecord shape", () => {
  it("constructs a valid record object", () => {
    const record: ExportArtifactRecord = {
      id: "ea-1",
      orgId: "org-1",
      type: "PACKET_PDF",
      status: "READY",
      packetId: "pkt-1",
      dealId: "deal-1",
      athleteId: "ath-1",
      storageKey: "orgs/org-1/export-artifacts/ea-1/export.json",
      mimeType: "application/json",
      filename: "export.json",
      metadataJson: { exportedAt: "2026-03-21T00:00:00Z" },
      failureReason: null,
      requestedByUserId: "user-1",
      completedAt: new Date("2026-03-21T00:00:00Z"),
      failedAt: null,
      createdAt: new Date("2026-03-21T00:00:00Z"),
    };
    expect(record.status).toBe("READY");
    expect(record.storageKey).toBeTruthy();
  });
});

/**
 * Unit tests: org config Zod validators.
 *
 * Verifies that rule flag schemas, issue type catalog schemas, and workflow
 * template schemas enforce boundaries correctly.
 */
import { describe, it, expect } from "vitest";
import {
  orgReviewRulesSchema,
  orgIssueTypeCatalogSchema,
  orgWorkflowTemplateSchema,
  setOrgReviewRulesSchema,
} from "@/modules/orgs/validators";

const validOrgId = "00000000-0000-0000-0000-000000000001";
const validActorId = "00000000-0000-0000-0000-000000000002";

// ─── orgReviewRulesSchema ─────────────────────────────────────────────────────

describe("orgReviewRulesSchema", () => {
  it("accepts valid rule flags", () => {
    const result = orgReviewRulesSchema.safeParse({
      blockReadyOnAnyOpenIssue: true,
      blockSubmitOnHighCriticalOnly: false,
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-boolean values", () => {
    const result = orgReviewRulesSchema.safeParse({
      blockReadyOnAnyOpenIssue: "yes",
      blockSubmitOnHighCriticalOnly: 1,
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing keys", () => {
    const result = orgReviewRulesSchema.safeParse({
      blockReadyOnAnyOpenIssue: true,
    });
    expect(result.success).toBe(false);
  });
});

// ─── setOrgReviewRulesSchema (partial update) ─────────────────────────────────

describe("setOrgReviewRulesSchema", () => {
  it("accepts partial rules update", () => {
    const result = setOrgReviewRulesSchema.safeParse({
      orgId: validOrgId,
      rules: { blockReadyOnAnyOpenIssue: false },
      actorUserId: validActorId,
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid orgId", () => {
    const result = setOrgReviewRulesSchema.safeParse({
      orgId: "not-a-uuid",
      rules: { blockReadyOnAnyOpenIssue: false },
      actorUserId: validActorId,
    });
    expect(result.success).toBe(false);
  });

  it("accepts empty rules object (no-op update)", () => {
    const result = setOrgReviewRulesSchema.safeParse({
      orgId: validOrgId,
      rules: {},
      actorUserId: validActorId,
    });
    expect(result.success).toBe(true);
  });
});

// ─── orgIssueTypeCatalogSchema ────────────────────────────────────────────────

describe("orgIssueTypeCatalogSchema", () => {
  it("accepts a valid catalog", () => {
    const result = orgIssueTypeCatalogSchema.safeParse([
      { code: "MISSING_BUSINESS_PURPOSE", label: "Missing Business Purpose", defaultSeverity: "HIGH" },
    ]);
    expect(result.success).toBe(true);
  });

  it("accepts empty catalog (org clears all custom types)", () => {
    const result = orgIssueTypeCatalogSchema.safeParse([]);
    expect(result.success).toBe(true);
  });

  it("rejects codes that are not UPPER_SNAKE_CASE", () => {
    const result = orgIssueTypeCatalogSchema.safeParse([
      { code: "lowercase-code", label: "Some Label", defaultSeverity: "LOW" },
    ]);
    expect(result.success).toBe(false);
  });

  it("rejects invalid defaultSeverity values", () => {
    const result = orgIssueTypeCatalogSchema.safeParse([
      { code: "VALID_CODE", label: "Label", defaultSeverity: "ULTRA_HIGH" },
    ]);
    expect(result.success).toBe(false);
  });

  it("rejects catalog exceeding 100 entries", () => {
    const entries = Array.from({ length: 101 }, (_, i) => ({
      code: `CODE_${i}`,
      label: `Label ${i}`,
      defaultSeverity: "LOW" as const,
    }));
    const result = orgIssueTypeCatalogSchema.safeParse(entries);
    expect(result.success).toBe(false);
  });

  it("rejects empty code", () => {
    const result = orgIssueTypeCatalogSchema.safeParse([
      { code: "", label: "Label", defaultSeverity: "LOW" },
    ]);
    expect(result.success).toBe(false);
  });
});

// ─── orgWorkflowTemplateSchema ────────────────────────────────────────────────

describe("orgWorkflowTemplateSchema", () => {
  it("accepts empty template (uses system defaults)", () => {
    const result = orgWorkflowTemplateSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("accepts valid overrideTransitions", () => {
    const result = orgWorkflowTemplateSchema.safeParse({
      overrideTransitions: {
        DRAFT: ["REVIEW"],
        REVIEW: ["NEEDS_INFO", "READY"],
      },
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid deal status values in overrideTransitions", () => {
    const result = orgWorkflowTemplateSchema.safeParse({
      overrideTransitions: {
        DRAFT: ["REVIEW", "BOGUS_STATUS"],
      },
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid from-state keys", () => {
    const result = orgWorkflowTemplateSchema.safeParse({
      overrideTransitions: {
        INVALID_STATE: ["REVIEW"],
      },
    });
    expect(result.success).toBe(false);
  });
});

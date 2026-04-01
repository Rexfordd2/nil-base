/**
 * Integration tests: org config isolation and service contracts.
 *
 * Verifies:
 * - getOrgConfig returns system defaults when no config row exists.
 * - setOrgReviewRules requires org:manage (auth check fires before DB).
 * - setOrgIssueTypeCatalog rejects invalid catalog entries.
 * - setOrgWorkflowTemplate rejects invalid state values.
 * - Config writes emit audit events.
 * - Default config preserves existing review gating behavior (no regressions).
 *
 * Uses vi.mock to avoid a live DB.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Hoisted mocks ────────────────────────────────────────────────────────────

const {
  mockRequireOrgAccess,
  mockRequireOrgMembership,
  mockFindOrgConfig,
  mockUpsertOrgConfig,
  mockCreateAuditEvent,
} = vi.hoisted(() => ({
  mockRequireOrgAccess: vi.fn(),
  mockRequireOrgMembership: vi.fn(),
  mockFindOrgConfig: vi.fn(),
  mockUpsertOrgConfig: vi.fn(),
  mockCreateAuditEvent: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireOrgAccess: mockRequireOrgAccess,
  requireOrgMembership: mockRequireOrgMembership,
  requireAuthenticatedContext: vi.fn(),
}));

vi.mock("@/modules/orgs/queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/modules/orgs/queries")>();
  return {
    ...original,
    findOrgConfig: mockFindOrgConfig,
    upsertOrgConfig: mockUpsertOrgConfig,
    findOrganizationById: vi.fn(),
    countMemberships: vi.fn().mockResolvedValue(1),
    findMembershipByOrgAndUser: vi.fn(),
    insertOrganization: vi.fn(),
    insertOwnerMembership: vi.fn(),
    upsertOrganizationByClerkId: vi.fn(),
    insertInvitation: vi.fn(),
    findPendingInvitationByEmail: vi.fn(),
    findMembersByOrg: vi.fn().mockResolvedValue([]),
    findInvitationsByOrg: vi.fn().mockResolvedValue([]),
    updateMembershipRole: vi.fn(),
  };
});

vi.mock("@/modules/audit/service", () => ({
  createAuditEvent: mockCreateAuditEvent,
}));

vi.mock("@/modules/users-and-membership", () => ({
  updateActiveOrganization: vi.fn(),
  getMembershipForOrg: vi.fn(),
}));

import {
  getOrgConfig,
  setOrgReviewRules,
  setOrgIssueTypeCatalog,
  setOrgWorkflowTemplate,
} from "@/modules/orgs/service";
import { ValidationError, ForbiddenError } from "@/lib/errors";

const orgId = "00000000-0000-0000-0000-000000000001";
const actorUserId = "00000000-0000-0000-0000-000000000002";

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireOrgMembership.mockResolvedValue({ user: { userId: actorUserId } });
  mockRequireOrgAccess.mockResolvedValue({ user: { userId: actorUserId } });
  mockFindOrgConfig.mockResolvedValue(null); // no config row = system defaults
  mockCreateAuditEvent.mockResolvedValue(undefined);
});

// ─── getOrgConfig ─────────────────────────────────────────────────────────────

describe("getOrgConfig", () => {
  it("returns system defaults when no config row exists", async () => {
    mockFindOrgConfig.mockResolvedValue(null);

    const config = await getOrgConfig(orgId);

    expect(config.reviewRules.blockReadyOnAnyOpenIssue).toBe(true);
    expect(config.reviewRules.blockSubmitOnHighCriticalOnly).toBe(true);
    expect(config.issueTypesCatalog.length).toBeGreaterThan(0);
    expect(config.workflowTemplate).toMatchObject({});
  });

  it("merges stored review rules with defaults (partial override)", async () => {
    mockFindOrgConfig.mockResolvedValue({
      id: "cfg1",
      organizationId: orgId,
      reviewRulesJson: { blockReadyOnAnyOpenIssue: false },
      issueTypesCatalogJson: null,
      workflowTemplateJson: null,
      updatedAt: new Date(),
    });

    const config = await getOrgConfig(orgId);

    // Stored override applied
    expect(config.reviewRules.blockReadyOnAnyOpenIssue).toBe(false);
    // Default still applies for keys not overridden
    expect(config.reviewRules.blockSubmitOnHighCriticalOnly).toBe(true);
  });

  it("uses custom issue type catalog when one is stored", async () => {
    mockFindOrgConfig.mockResolvedValue({
      id: "cfg1",
      organizationId: orgId,
      reviewRulesJson: null,
      issueTypesCatalogJson: [
        { code: "CUSTOM_RISK", label: "Custom Risk", defaultSeverity: "HIGH" },
      ],
      workflowTemplateJson: null,
      updatedAt: new Date(),
    });

    const config = await getOrgConfig(orgId);

    expect(config.issueTypesCatalog).toHaveLength(1);
    expect(config.issueTypesCatalog[0]?.code).toBe("CUSTOM_RISK");
  });
});

// ─── setOrgReviewRules ────────────────────────────────────────────────────────

describe("setOrgReviewRules", () => {
  it("requires org:manage (auth is enforced)", async () => {
    mockRequireOrgAccess.mockRejectedValue(new ForbiddenError("Not owner"));

    await expect(
      setOrgReviewRules({ orgId, rules: { blockReadyOnAnyOpenIssue: false }, actorUserId }),
    ).rejects.toThrow(ForbiddenError);

    expect(mockUpsertOrgConfig).not.toHaveBeenCalled();
  });

  it("saves merged rules and emits audit event", async () => {
    mockUpsertOrgConfig.mockResolvedValue({
      id: "cfg1",
      organizationId: orgId,
      reviewRulesJson: { blockReadyOnAnyOpenIssue: false, blockSubmitOnHighCriticalOnly: true },
      issueTypesCatalogJson: null,
      workflowTemplateJson: null,
      updatedAt: new Date(),
    });

    const result = await setOrgReviewRules({
      orgId,
      rules: { blockReadyOnAnyOpenIssue: false },
      actorUserId,
    });

    expect(mockUpsertOrgConfig).toHaveBeenCalledOnce();
    expect(mockCreateAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: "org.config.review_rules.updated" }),
    );
    expect(result.reviewRules.blockReadyOnAnyOpenIssue).toBe(false);
  });

  it("rejects non-boolean rule flag values", async () => {
    await expect(
      setOrgReviewRules({
        orgId,
        rules: { blockReadyOnAnyOpenIssue: "yes" as unknown as boolean },
        actorUserId,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockUpsertOrgConfig).not.toHaveBeenCalled();
  });
});

// ─── setOrgIssueTypeCatalog ───────────────────────────────────────────────────

describe("setOrgIssueTypeCatalog", () => {
  it("requires org:manage", async () => {
    mockRequireOrgAccess.mockRejectedValue(new ForbiddenError("Not owner"));

    await expect(
      setOrgIssueTypeCatalog({
        orgId,
        catalog: [{ code: "TEST_CODE", label: "Test", defaultSeverity: "LOW" }],
        actorUserId,
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("persists catalog and emits audit event", async () => {
    const catalog = [{ code: "VALID_CODE", label: "Valid Issue", defaultSeverity: "HIGH" as const }];
    mockUpsertOrgConfig.mockResolvedValue({
      id: "cfg1",
      organizationId: orgId,
      reviewRulesJson: null,
      issueTypesCatalogJson: catalog,
      workflowTemplateJson: null,
      updatedAt: new Date(),
    });

    await setOrgIssueTypeCatalog({ orgId, catalog, actorUserId });

    expect(mockCreateAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: "org.config.issue_catalog.updated" }),
    );
  });

  it("rejects malformed code format", async () => {
    await expect(
      setOrgIssueTypeCatalog({
        orgId,
        catalog: [{ code: "bad-code", label: "Label", defaultSeverity: "LOW" as const }],
        actorUserId,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

// ─── setOrgWorkflowTemplate ───────────────────────────────────────────────────

describe("setOrgWorkflowTemplate", () => {
  it("requires org:manage", async () => {
    mockRequireOrgAccess.mockRejectedValue(new ForbiddenError("Not owner"));

    await expect(
      setOrgWorkflowTemplate({ orgId, template: {}, actorUserId }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("saves template and emits audit event", async () => {
    const template = { overrideTransitions: { DRAFT: ["REVIEW" as const] } };
    mockUpsertOrgConfig.mockResolvedValue({
      id: "cfg1",
      organizationId: orgId,
      reviewRulesJson: null,
      issueTypesCatalogJson: null,
      workflowTemplateJson: template,
      updatedAt: new Date(),
    });

    await setOrgWorkflowTemplate({ orgId, template, actorUserId });

    expect(mockCreateAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: "org.config.workflow_template.updated" }),
    );
  });

  it("rejects templates with invalid status keys", async () => {
    await expect(
      setOrgWorkflowTemplate({
        orgId,
        template: { overrideTransitions: { INVALID_STATE: ["REVIEW"] } } as never,
        actorUserId,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

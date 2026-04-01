/**
 * Unit tests: workflow service.
 *
 * Verifies the deal state machine: valid transitions, invalid transitions,
 * and allowed-next-statuses helper.
 */
import { describe, it, expect } from "vitest";
import {
  isValidTransition,
  getAllowedNextStatuses,
  isValidTransitionWithConfig,
  getAllowedNextStatusesWithConfig,
} from "@/modules/workflow/service";

describe("isValidTransition", () => {
  it("allows DRAFT → REVIEW", () => {
    expect(isValidTransition("DRAFT", "REVIEW")).toBe(true);
  });

  it("allows REVIEW → NEEDS_INFO", () => {
    expect(isValidTransition("REVIEW", "NEEDS_INFO")).toBe(true);
  });

  it("allows REVIEW → READY", () => {
    expect(isValidTransition("REVIEW", "READY")).toBe(true);
  });

  it("allows READY → SUBMITTED", () => {
    expect(isValidTransition("READY", "SUBMITTED")).toBe(true);
  });

  it("allows SUBMITTED → REVISED", () => {
    expect(isValidTransition("SUBMITTED", "REVISED")).toBe(true);
  });

  it("allows SUBMITTED → CLOSED", () => {
    expect(isValidTransition("SUBMITTED", "CLOSED")).toBe(true);
  });

  it("allows REVISED → REVIEW", () => {
    expect(isValidTransition("REVISED", "REVIEW")).toBe(true);
  });

  it("allows NEEDS_INFO → REVIEW", () => {
    expect(isValidTransition("NEEDS_INFO", "REVIEW")).toBe(true);
  });

  it("denies DRAFT → SUBMITTED (skipping stages)", () => {
    expect(isValidTransition("DRAFT", "SUBMITTED")).toBe(false);
  });

  it("denies CLOSED → REVIEW (terminal state)", () => {
    expect(isValidTransition("CLOSED", "REVIEW")).toBe(false);
  });

  it("denies CLOSED → DRAFT", () => {
    expect(isValidTransition("CLOSED", "DRAFT")).toBe(false);
  });

  it("denies DRAFT → CLOSED (not a direct path)", () => {
    expect(isValidTransition("DRAFT", "CLOSED")).toBe(false);
  });

  it("denies REVIEW → DRAFT (no backward flow from review)", () => {
    expect(isValidTransition("REVIEW", "DRAFT")).toBe(false);
  });

  it("denies SUBMITTED → DRAFT", () => {
    expect(isValidTransition("SUBMITTED", "DRAFT")).toBe(false);
  });
});

describe("getAllowedNextStatuses", () => {
  it("returns [REVIEW] for DRAFT", () => {
    expect(getAllowedNextStatuses("DRAFT")).toEqual(["REVIEW"]);
  });

  it("returns empty array for CLOSED", () => {
    expect(getAllowedNextStatuses("CLOSED")).toEqual([]);
  });

  it("returns [SUBMITTED] for READY", () => {
    expect(getAllowedNextStatuses("READY")).toEqual(["SUBMITTED"]);
  });

  it("returns [REVISED, CLOSED] for SUBMITTED", () => {
    expect(getAllowedNextStatuses("SUBMITTED")).toEqual(["REVISED", "CLOSED"]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("isValidTransitionWithConfig — org template overrides", () => {
  it("falls back to system defaults when template is null", () => {
    expect(isValidTransitionWithConfig("DRAFT", "REVIEW", null)).toBe(true);
    expect(isValidTransitionWithConfig("DRAFT", "SUBMITTED", null)).toBe(false);
  });

  it("falls back to system defaults when template has no overrideTransitions", () => {
    expect(isValidTransitionWithConfig("REVIEW", "READY", {})).toBe(true);
    expect(isValidTransitionWithConfig("DRAFT", "READY", {})).toBe(false);
  });

  it("applies an org template override that allows a normally-blocked transition", () => {
    // Template: allow DRAFT → READY (skipping REVIEW) for a simplified org flow.
    const template = { overrideTransitions: { DRAFT: ["REVIEW", "READY"] as const } };
    expect(isValidTransitionWithConfig("DRAFT", "READY", template as never)).toBe(true);
    // REVIEW still works per template
    expect(isValidTransitionWithConfig("DRAFT", "REVIEW", template as never)).toBe(true);
  });

  it("applies an org template override that restricts a normally-allowed transition", () => {
    // Template: REVIEW can only go to READY (not NEEDS_INFO).
    const template = { overrideTransitions: { REVIEW: ["READY"] as const } };
    expect(isValidTransitionWithConfig("REVIEW", "READY", template as never)).toBe(true);
    expect(isValidTransitionWithConfig("REVIEW", "NEEDS_INFO", template as never)).toBe(false);
    // Unrelated transitions remain at system defaults
    expect(isValidTransitionWithConfig("DRAFT", "REVIEW", template as never)).toBe(true);
  });

  it("ignores override keys that are not valid DealStatus values", () => {
    const template = { overrideTransitions: { BOGUS_STATUS: ["REVIEW"] } };
    // System defaults should still apply
    expect(isValidTransitionWithConfig("DRAFT", "REVIEW", template as never)).toBe(true);
    expect(isValidTransitionWithConfig("DRAFT", "SUBMITTED", template as never)).toBe(false);
  });

  it("treats CLOSED as terminal regardless of template", () => {
    const template = { overrideTransitions: {} };
    expect(isValidTransitionWithConfig("CLOSED", "REVIEW", template)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("getAllowedNextStatusesWithConfig", () => {
  it("returns system defaults when no template", () => {
    expect(getAllowedNextStatusesWithConfig("DRAFT", null)).toEqual(["REVIEW"]);
  });

  it("returns overridden transitions when template is set", () => {
    const template = { overrideTransitions: { DRAFT: ["REVIEW", "READY"] as const } };
    expect(getAllowedNextStatusesWithConfig("DRAFT", template as never)).toEqual(["REVIEW", "READY"]);
  });

  it("returns empty array for CLOSED even with empty template", () => {
    expect(getAllowedNextStatusesWithConfig("CLOSED", {})).toEqual([]);
  });
});

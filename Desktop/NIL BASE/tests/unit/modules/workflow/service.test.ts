/**
 * Unit tests: workflow service.
 *
 * Verifies the deal state machine: valid transitions, invalid transitions,
 * and allowed-next-statuses helper.
 */
import { describe, it, expect } from "vitest";
import { isValidTransition, getAllowedNextStatuses } from "@/modules/workflow/service";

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

import { describe, expect, it } from "vitest";
import {
  activeScenario,
  createInitialBundle,
  evidencePacket,
  analysisFor,
  reduceDemo,
  tasksForRole,
} from "@/lib/demo/interactive-session";

describe("interactive demo session", () => {
  it("keeps three fictional scenarios and never stores an organization id", () => {
    const bundle = createInitialBundle();
    const serialized = JSON.stringify(bundle);
    expect(serialized).not.toContain("organizationId");
    expect(serialized).not.toContain("clerk");
    expect(Object.keys(bundle.scenarios)).toEqual(["ca-high-school", "ncaa-di", "brand-review"]);
  });

  it("changes completeness when a missing field is filled and records a revision", () => {
    let bundle = createInitialBundle();
    const before = analysisFor(activeScenario(bundle)).completenessPercent;
    bundle = reduceDemo(bundle, { type: "update-terms", terms: { schoolAffiliation: "none" } });
    const after = analysisFor(activeScenario(bundle)).completenessPercent;
    expect(after).toBeGreaterThan(before);

    bundle = reduceDemo(bundle, { type: "select-role", role: "parent" });
    expect(tasksForRole(activeScenario(bundle), analysisFor(activeScenario(bundle))).some((task) => task.owner === "parent")).toBe(true);

    bundle = reduceDemo(bundle, { type: "request-revision", note: "Need the product name." });
    expect(activeScenario(bundle).workflowStatus).toBe("needs_information");
    bundle = reduceDemo(bundle, { type: "respond-revision", note: "The product is a local hoodie with no school marks." });
    const packet = evidencePacket(activeScenario(bundle), analysisFor(activeScenario(bundle)));
    expect(packet.evidence.some((item) => item.detail.includes("local hoodie"))).toBe(true);
    expect(packet.label).toContain("SIMULATED DEMO");
  });

  it("blocks a cleared status without official evidence and resets to the original scenario", () => {
    let bundle = reduceDemo(createInitialBundle(), {
      type: "set-official",
      officialOutcome: "OFFICIALLY_CLEARED_VERIFIED",
      officialReference: "",
      officialEvidenceNote: "",
      officialAttestation: false,
    });
    expect(activeScenario(bundle).workflowStatus).toBe("draft");
    bundle = reduceDemo(bundle, { type: "update-terms", terms: { cashAmount: 50 } });
    bundle = reduceDemo(bundle, { type: "reset", scenarioId: "ca-high-school" });
    expect(activeScenario(bundle).terms.cashAmount).toBeNull();
    expect(activeScenario(bundle).terms.schoolAffiliation).toBe("unknown");
  });

  it("shows a Division I reporting estimate only for the Division I scenario", () => {
    const bundle = reduceDemo(createInitialBundle(), { type: "select-scenario", scenarioId: "ncaa-di" });
    const analysis = analysisFor(activeScenario(bundle));
    expect(analysis.reporting.applies).toBe(true);
    expect(analysis.reporting.totalValue).toBe(10400);
    expect(analysis.reporting.deadline).toBe("2026-11-09");
  });
});

import { describe, expect, it } from "vitest";
import {
  addWeekdays,
  analyzeDeal,
  assessOfficialClearance,
  assessReporting,
  blankDealTerms,
  evaluateGuardianAccess,
  type GuidanceProfile,
} from "@/modules/nil-guidance";

const highSchool: GuidanceProfile = {
  ageBand: "UNDER_18",
  jurisdiction: "CA",
  pathway: "HIGH_SCHOOL",
  governingBody: "CIF",
  division: "High school",
  schoolName: "Bayshore High School",
  desiredActivity: "Apparel",
  hasProposedDeal: true,
  parentInvolved: true,
  advisorInvolved: false,
  complianceInvolved: false,
};

const divisionOne: GuidanceProfile = {
  ...highSchool,
  ageBand: "EIGHTEEN_OR_OLDER",
  pathway: "NCAA_DI",
  governingBody: "NCAA",
  division: "Division I",
};

describe("NIL guidance", () => {
  it("does not apply the Division I NIL Go deadline to a California high-school athlete", () => {
    const terms = blankDealTerms();
    terms.cashAmount = 1000;
    terms.noncashValue = 0;
    terms.contingentValue = 0;
    terms.agreementDate = "2026-11-02";
    const reporting = assessReporting(highSchool, terms);
    expect(reporting.applies).toBe(false);
    expect(reporting.deadline).toBeNull();
    expect(reporting.headline).toContain("high-school");
  });

  it("flags school marks for a California high-school deal and cites CIF-SS", () => {
    const terms = blankDealTerms();
    terms.schoolAffiliation = "uses_marks";
    const analysis = analyzeDeal(highSchool, terms);
    const finding = analysis.findings.find((item) => item.id === "school-marks");
    expect(finding?.source.organization).toBe("CIF Southern Section");
    expect(finding?.supportingField).toBe("schoolAffiliation");
    expect(analysis.checklist.some((item) => item.owner === "parent")).toBe(true);
  });

  it("estimates five weekdays and keeps the Division I total inclusive of noncash value", () => {
    expect(addWeekdays("2026-11-02", 5)).toBe("2026-11-09");
    const terms = blankDealTerms();
    terms.cashAmount = 8000;
    terms.noncashValue = 400;
    terms.contingentValue = 2000;
    terms.agreementDate = "2026-11-02";
    const reporting = assessReporting(divisionOne, terms);
    expect(reporting.applies).toBe(true);
    expect(reporting.totalValue).toBe(10400);
    expect(reporting.deadline).toBe("2026-11-09");
    expect(reporting.deadlineNote).toContain("not a NIL Go filing");
  });

  it("does not apply the five-day NIL Go rule to Division II", () => {
    const reporting = assessReporting({ ...divisionOne, pathway: "NCAA_DII", division: "Division II" }, blankDealTerms());
    expect(reporting.applies).toBe(false);
    expect(reporting.headline).toContain("not applied");
  });

  it("refuses official clearance without a reference, evidence, and attestation", () => {
    expect(assessOfficialClearance({
      outcome: "OFFICIALLY_CLEARED_VERIFIED",
      submissionReference: "",
      evidenceNote: "",
      verifierAttestation: false,
    }).allowed).toBe(false);
    expect(assessOfficialClearance({
      outcome: "OFFICIALLY_CLEARED_VERIFIED",
      submissionReference: "NILGO-1234",
      evidenceNote: "Reviewed the NIL Go confirmation stored by the compliance office.",
      verifierAttestation: true,
    }).allowed).toBe(true);
  });

  it("does not treat unknown age or a minor-guardian scope as access to an adult record", () => {
    expect(evaluateGuardianAccess({
      guardianUserId: "guardian",
      requestingUserId: "guardian",
      portalAuthorized: true,
      accessScope: "MINOR_GUARDIAN",
      athleteDateOfBirth: null,
      asOf: new Date("2026-11-07T00:00:00.000Z"),
    }).allowed).toBe(false);

    expect(evaluateGuardianAccess({
      guardianUserId: "guardian",
      requestingUserId: "guardian",
      portalAuthorized: true,
      accessScope: "MINOR_GUARDIAN",
      athleteDateOfBirth: new Date("2000-01-01T00:00:00.000Z"),
      asOf: new Date("2026-11-07T00:00:00.000Z"),
    }).allowed).toBe(false);

    expect(evaluateGuardianAccess({
      guardianUserId: "guardian",
      requestingUserId: "other",
      portalAuthorized: true,
      accessScope: "MINOR_GUARDIAN",
      athleteDateOfBirth: new Date("2010-01-01T00:00:00.000Z"),
      asOf: new Date("2026-11-07T00:00:00.000Z"),
    }).allowed).toBe(false);

    expect(evaluateGuardianAccess({
      guardianUserId: "guardian",
      requestingUserId: "guardian",
      portalAuthorized: true,
      accessScope: "MINOR_GUARDIAN",
      athleteDateOfBirth: new Date("2010-01-01T00:00:00.000Z"),
      asOf: new Date("2026-11-07T00:00:00.000Z"),
    }).allowed).toBe(true);
  });

  it("still returns a manual checklist when no AI provider is involved", () => {
    const analysis = analyzeDeal(divisionOne, blankDealTerms());
    expect(analysis.checklist.length).toBeGreaterThan(0);
    expect(analysis.disclaimer).toContain("does not clear eligibility");
  });
});

import { describe, expect, it } from "vitest";
import {
  calendarDateIso,
  formatCalendarDate,
  isAtLeastAge,
  parseCalendarDate,
} from "@/lib/calendar-date";
import { evaluateGuardianAccess } from "@/modules/nil-guidance";

describe("calendar dates", () => {
  it("keeps 2010-04-12 on that calendar day in Los Angeles and UTC", () => {
    const stored = parseCalendarDate("2010-04-12");
    expect(calendarDateIso(stored)).toBe("2010-04-12");
    expect(formatCalendarDate(stored)).toBe("Apr 12, 2010");
    expect(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Los_Angeles",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(stored),
    ).toBe("04/11/2010");
    expect(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(stored),
    ).toBe("Apr 12, 2010");
  });

  it("rejects impossible dates and keeps month, year, and daylight-saving boundaries", () => {
    expect(() => parseCalendarDate("2010-02-29")).toThrow(/does not exist/);
    expect(() => parseCalendarDate("04/12/2010")).toThrow(/YYYY-MM-DD/);
    for (const value of ["2010-01-01", "2010-12-31", "2008-02-29", "2026-03-08", "2026-11-01"]) {
      expect(calendarDateIso(parseCalendarDate(value))).toBe(value);
    }
  });

  it("uses the civil calendar for the eighteenth birthday", () => {
    const born = parseCalendarDate("2008-11-07");
    const eveningBeforeInLosAngeles = new Date("2026-11-07T03:30:00.000Z");
    const morningOfBirthdayInLosAngeles = new Date("2026-11-07T08:30:00.000Z");

    expect(isAtLeastAge(born, eveningBeforeInLosAngeles, 18, "America/Los_Angeles")).toBe(false);
    expect(isAtLeastAge(born, eveningBeforeInLosAngeles, 18, "UTC")).toBe(true);
    expect(isAtLeastAge(born, morningOfBirthdayInLosAngeles, 18, "America/Los_Angeles")).toBe(true);
    expect(isAtLeastAge(born, morningOfBirthdayInLosAngeles, 18, "UTC")).toBe(true);

    const minorScope = {
      guardianUserId: "guardian",
      requestingUserId: "guardian",
      portalAuthorized: true,
      accessScope: "MINOR_GUARDIAN" as const,
      athleteDateOfBirth: born,
    };
    expect(
      evaluateGuardianAccess({
        ...minorScope,
        asOf: eveningBeforeInLosAngeles,
        timeZone: "America/Los_Angeles",
      }).allowed,
    ).toBe(true);
    expect(
      evaluateGuardianAccess({
        ...minorScope,
        asOf: morningOfBirthdayInLosAngeles,
        timeZone: "America/Los_Angeles",
      }).allowed,
    ).toBe(false);
    expect(
      evaluateGuardianAccess({
        ...minorScope,
        asOf: morningOfBirthdayInLosAngeles,
        timeZone: "UTC",
      }).allowed,
    ).toBe(false);
  });
});

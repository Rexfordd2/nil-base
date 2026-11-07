import { describe, expect, it } from "vitest";
import { toGuidancePathway } from "@/modules/family-pathway/map";

describe("pathway mapping", () => {
  it("keeps Division II and Division III out of the Division I reporting pathway", () => {
    expect(toGuidancePathway({ pathway: "COLLEGE", governingBody: "NCAA", division: "Division II" })).toBe("NCAA_DII");
    expect(toGuidancePathway({ pathway: "COLLEGE", governingBody: "NCAA", division: "Division III" })).toBe("NCAA_DIII");
    expect(toGuidancePathway({ pathway: "COLLEGE", governingBody: "NCAA", division: "Division I" })).toBe("NCAA_DI");
    expect(toGuidancePathway({ pathway: "HIGH_SCHOOL", governingBody: "CIF", division: "High school" })).toBe("HIGH_SCHOOL");
    expect(toGuidancePathway({ pathway: "TRANSFER", governingBody: "NCAA", division: "unknown" })).toBe("OTHER_UNKNOWN");
    expect(toGuidancePathway({ pathway: "COLLEGE", governingBody: "NAIA", division: "NAIA" })).toBe("NAIA");
  });
});

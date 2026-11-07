/**
 * Cited NIL sources reviewed for the November 2026 product update.
 * Statements are classified. This module is not an official rules service.
 */

export const GUIDANCE_LAST_REVIEWED = "2026-11-07";

export type RuleClassification =
  | "verified_current_rule"
  | "interpretation_professional_review"
  | "product_recommendation"
  | "unknown_or_jurisdiction_dependent";

export interface RuleSource {
  id: string;
  title: string;
  organization: string;
  jurisdiction: string;
  url: string;
  effectiveDate: string;
  lastReviewed: string;
  applicability: string;
  version: string;
  classification: RuleClassification;
  statement: string;
}

export const RULE_SOURCES: RuleSource[] = [
  {
    id: "ncaa-nil-definition",
    title: "What counts as an NIL deal",
    organization: "NCAA",
    jurisdiction: "NCAA student-athletes addressed on the NCAA NIL page",
    url: "https://www.ncaa.org/student-athletes/name-image-likeness/",
    effectiveDate: "Page content reviewed 2026-11-07; House settlement context dated 2025-06-06 on related IRS and CSC pages",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "The NCAA page's own examples. Do not treat it as the rulebook for every high-school, NAIA, or junior-college athlete.",
    version: "NCAA.org NIL page as fetched 2026-11-07",
    classification: "verified_current_rule",
    statement:
      "An NIL deal is compensation in money, products, or services for use of name, image, or likeness, such as social posts, appearances, or endorsements. The page says a deal needs a valid business purpose and that pay with no promotional activity, undefined future use, and pay-for-play are not allowed.",
  },
  {
    id: "ncaa-di-prospect-reporting",
    title: "High-school prospects planning to play Division I",
    organization: "NCAA",
    jurisdiction: "High-school prospects who will play NCAA Division I",
    url: "https://www.ncaa.org/student-athletes/name-image-likeness/",
    effectiveDate: "Deals worth $600 or more since 2025-07-01, or starting junior year of high school, whichever is later",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Prospects planning to play Division I. A current high-school athlete with no Division I plan is not automatically in this duty.",
    version: "NCAA.org NIL page as fetched 2026-11-07",
    classification: "verified_current_rule",
    statement:
      "Report third-party NIL deals worth $600 or more, including smaller payments from the same payer that total $600 or more, within 14 days after full-time classes start or before the first Division I game, whichever comes first, in NIL Go.",
  },
  {
    id: "csc-nil-go-di-reporting",
    title: "Division I third-party NIL reporting",
    organization: "College Sports Commission",
    jurisdiction: "NCAA Division I student-athletes",
    url: "https://www.collegesportscommission.org/focus-areas/nil/",
    effectiveDate: "CSC describes the duty as current; CSC FAQ dates the reporting start at 2025-06-07",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "NCAA Division I only. Not a Division II, Division III, NAIA, or high-school rule.",
    version: "CSC NIL focus page as fetched 2026-11-07",
    classification: "verified_current_rule",
    statement:
      "All NCAA Division I student-athletes must report third-party NIL deals with a total value of $600 or more to NIL Go within five business days of execution or agreement on payment terms. NIL Go clearance is a CSC decision. NIL Base does not submit deals and does not decide clearance.",
  },
  {
    id: "csc-rules-bylaw-22",
    title: "NIL reporting, associated entities, and the clearinghouse",
    organization: "College Sports Commission",
    jurisdiction: "NCAA Division I / House settlement rules as published by the CSC",
    url: "https://www.collegesportscommission.org/resources/rules-policies/",
    effectiveDate: "CSC page cites NCAA Bylaw 22.2.2 and prospect timing in Bylaw 22.2.2.5",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Division I noninstitutional NIL. Institutional payments are described separately from third-party NIL deals on the CSC FAQ.",
    version: "CSC rules and policies page as fetched 2026-11-07",
    classification: "verified_current_rule",
    statement:
      "The CSC states that Bylaw 22.2.2 requires Division I student-athletes to report noninstitutional NIL contracts or payment terms of $600 or more, with written documentation, within five business days. Failure to report can make the student-athlete ineligible. Prospects enrolling at Division I report covered deals within 14 days after initial enrollment or before the first Division I game, whichever comes first.",
  },
  {
    id: "csc-associated-and-vbp",
    title: "Associated status, valid business purpose, and range of compensation",
    organization: "College Sports Commission",
    jurisdiction: "NCAA Division I third-party NIL evaluated in NIL Go",
    url: "https://www.collegesportscommission.org/focus-areas/nil/",
    effectiveDate: "Range-of-compensation review limit stated as of July 2026",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Deals the CSC evaluates. Associated-entity tests are fact-specific.",
    version: "CSC NIL focus page as fetched 2026-11-07",
    classification: "verified_current_rule",
    statement:
      "NIL Go evaluates associated status, a valid business purpose related to goods or services sold to the public for profit, and range of compensation. As of July 2026, deals valued between $600 and $15,000 are not subjected to range-of-compensation review unless the student-athlete has reached $50,000 in associated deals in an academic year. Paying for NIL rights without a specific activation may fail the associated-entity requirement.",
  },
  {
    id: "csc-opt-in-tension",
    title: "Who the CSC reporting duty covers",
    organization: "College Sports Commission",
    jurisdiction: "NCAA Division I",
    url: "https://www.collegesportscommission.org/resources/faq/",
    effectiveDate: "FAQ statement: as of 2025-06-07",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Division I. Confirm opt-in facts with the school before relying on either CSC sentence alone.",
    version: "CSC FAQ as fetched 2026-11-07, compared with the CSC homepage the same day",
    classification: "interpretation_professional_review",
    statement:
      "The CSC FAQ says every Division I student-athlete must report covered third-party deals whether or not the school opted into the House settlement. The CSC homepage describes enforcement at schools participating in the settlement. Those sentences need a compliance officer or counsel to reconcile for a specific school. NIL Base shows both and does not pick a winner.",
  },
  {
    id: "csc-documentation-memo",
    title: "Written deal documentation and agreement labels",
    organization: "College Sports Commission",
    jurisdiction: "NCAA Division I third-party NIL",
    url: "https://www.collegesportscommission.org/guidance-memo/third-party-nil-deals-revenue-share-reminder-april-7-2026/",
    effectiveDate: "2026-04-07 memo",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Division I reporting entries.",
    version: "CSC guidance memo dated 2026-04-07",
    classification: "verified_current_rule",
    statement:
      "A reported deal needs written documentation identifying the sponsor, facilitator if any, athlete obligations, time period, and compensation. Calling an agreement an agency or services agreement does not remove the reporting duty if the entity is paying for NIL. An institution may not guarantee a third-party NIL contract.",
  },
  {
    id: "ncaa-d2-summary-2026-27",
    title: "Division II NIL and pay-for-play limits",
    organization: "NCAA",
    jurisdiction: "NCAA Division II student-athletes",
    url: "https://ncaaorg.s3.amazonaws.com/compliance/forms/d2/2026-27/2026-27D2Comp_SummaryofNCAARegulations.pdf",
    effectiveDate: "2026-27 academic year summary",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Division II. This summary does not impose the Division I NIL Go process.",
    version: "2026-27 Division II Summary of Key Regulations",
    classification: "verified_current_rule",
    statement:
      "The 2026-27 Division II summary says NIL activity protected by an effective state law does not affect eligibility, and where no state law is in effect NIL activity still does not affect eligibility, while pay-for-play and improper recruiting inducements remain prohibited. It cites Bylaw 14.1.5. It does not mention NIL Go.",
  },
  {
    id: "ncaa-d2-d3-reporting-not-di",
    title: "Division II and III reporting is not the Division I NIL Go rule",
    organization: "NCAA",
    jurisdiction: "NCAA Divisions II and III",
    url: "https://ncaaorg.s3.amazonaws.com/committees/d3/workgrps/nil/Jul2026D3NILWG_Report.pdf",
    effectiveDate: "Working group videoconference 2026-07-28; a mentioned Division II legislative idea was aimed at the 2027 Convention and is not treated here as adopted law",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Division II and Division III. School and conference policy can still require disclosure.",
    version: "Division III NIL Working Group report, 2026-07-28",
    classification: "interpretation_professional_review",
    statement:
      "The working-group report says Division II staff described NIL reporting as something institutions or conferences would determine, and it describes the CSC as the Division I enforcement body after the House settlement. NIL Base therefore does not apply the five-business-day NIL Go deadline to Division II or III athletes. A school policy can still require its own report.",
  },
  {
    id: "naia-nil",
    title: "NAIA name, image, and likeness",
    organization: "NAIA",
    jurisdiction: "NAIA student-athletes",
    url: "https://www.naia.org/student-athletes/current/name-image-likeness/",
    effectiveDate: "NAIA NIL legislation adopted in 2020; page reviewed 2026-11-07",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "NAIA only. Not NIL Go.",
    version: "NAIA NIL page and NAIA interpretations page as fetched 2026-11-07",
    classification: "verified_current_rule",
    statement:
      "NAIA says student-athletes may be compensated for NIL in commercial products, enterprises, or appearances. If compensation is related to student-athlete status or the institution, the interpretations page says the athlete must notify the athletics director in writing. NAIA also says international students face U.S. visa limits and should get campus or legal advice before any U.S. NIL monetization.",
  },
  {
    id: "juco-nil-go-unknown",
    title: "Current JUCO athletes who are not in a Division I enrollment window",
    organization: "NCAA / NJCAA",
    jurisdiction: "Two-year college athletes",
    url: "https://www.ncaa.org/student-athletes/name-image-likeness/",
    effectiveDate: "NCAA prospect rule uses 2025-07-01 or two-year enrollment, whichever is later, for athletes planning to play Division I",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "A JUCO athlete planning to play Division I has the NCAA 14-day reporting window at the Division I school. NJCAA day-to-day policy was not verified from an NJCAA primary page in this review.",
    version: "NCAA.org NIL page as fetched 2026-11-07",
    classification: "unknown_or_jurisdiction_dependent",
    statement:
      "The NCAA page states the Division I enrollment reporting window for two-year college athletes. It does not establish the NJCAA's own current NIL bylaw. NIL Base does not tell a current JUCO athlete that NIL Go already governs the junior-college season.",
  },
  {
    id: "cif-ss-no-school-marks",
    title: "California high-school commercial NIL and school identity",
    organization: "CIF Southern Section",
    jurisdiction: "CIF Southern Section member schools; confirm the athlete's own CIF section and school policy",
    url: "https://cifss.org/wp-content/uploads/2026/08/2026.pdf",
    effectiveDate: "2026-27 CIF-SS eligibility workshop",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "California high-school athletes at CIF member schools. A school or district may be stricter. Another state's association is a different rule.",
    version: "2026-27 CIF-SS Athletic Director Eligibility Workshop",
    classification: "verified_current_rule",
    statement:
      "The CIF-SS workshop says a student may use their own name, image, and likeness, but not the school's. Students cannot represent the school in endorsement postings, wear anything that identifies the school, or use backgrounds that identify the school.",
  },
  {
    id: "cif-bylaw-212-qa-2022",
    title: "CIF amateur-status Q&A on endorsements",
    organization: "CIF",
    jurisdiction: "CIF member schools",
    url: "https://resources.finalsite.net/images/v1662131531/smhsorg/tabmz3qjtfqfqsc3ry5q/1CIFBylaw212C34QAs_1.pdf",
    effectiveDate: "2022-08 Q&A; underlying Bylaw 212.C.(3) and (4) described in that Q&A as adopted in May 2001",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Use with the athlete's current section constitution. This file is not a substitute for the 2026-27 CIF Constitution.",
    version: "CIF Bylaw 212.C.(3) and (4) Q&A, August 2022",
    classification: "interpretation_professional_review",
    statement:
      "The 2022 Q&A says an individual may do a commercial endorsement with no school team or school affiliation, and that a school or associated person arranging an individual endorsement may be treated as undue influence under Bylaw 510. Confirm the current constitution and section practice before treating the 2022 Q&A as the only text.",
  },
  {
    id: "irs-nil-income",
    title: "Name, image, and likeness income",
    organization: "Internal Revenue Service",
    jurisdiction: "United States federal tax",
    url: "https://www.irs.gov/businesses/small-businesses-self-employed/name-image-and-likeness-income",
    effectiveDate: "IRS page states the 1099-NEC $2,000 threshold for payments received in 2026; NIL income discussion references the 2021 interim policy and the 2025-06-06 House settlement approval",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Federal tax information. State tax, financial aid, and the athlete's filing status are separate.",
    version: "IRS NIL income page as fetched 2026-11-07",
    classification: "verified_current_rule",
    statement:
      "NIL gain in cash, property, or services is NIL income and is generally taxable even if no Form 1099 or W-2 is issued. Noncash items such as merchandise, gift cards, and services count. For 2026 payments, the page states a $2,000 Form 1099-NEC reporting threshold. NIL Base records amounts. It does not calculate tax or tell an athlete how to file.",
  },
  {
    id: "ftc-endorsement-255-5",
    title: "Disclosure of material connections",
    organization: "Federal Trade Commission",
    jurisdiction: "United States advertising",
    url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-B/part-255",
    effectiveDate: "88 FR 48102, 2023-07-26, unless otherwise noted. eCFR is not the official legal edition of the CFR.",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Endorsements, including athlete social posts and appearances, when a material connection would not be reasonably expected.",
    version: "16 CFR Part 255 as read on eCFR 2026-11-07",
    classification: "verified_current_rule",
    statement:
      "16 CFR 255.5 says a connection between an endorser and the seller that might materially affect the weight or credibility of the endorsement, and that the audience would not reasonably expect, must be disclosed clearly and conspicuously. Payment or free product can be a material connection. Whether a specific caption is clear is a fact question, not an automatic pass.",
  },
  {
    id: "minors-and-agents",
    title: "Minors' contracts and athlete-agent duties",
    organization: "State law",
    jurisdiction: "Varies by state. California has its own child-performer and athlete-agent statutes.",
    url: "https://www.ncaa.org/student-athletes/name-image-likeness/",
    effectiveDate: "Not established as one national rule in the sources reviewed on 2026-11-07",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Any athlete under 18, and any person acting as an athlete agent or representative.",
    version: "No single statute text was adopted as a product rule on 2026-11-07",
    classification: "unknown_or_jurisdiction_dependent",
    statement:
      "Guardian authority, court approval of a minor's contract, and athlete-agent registration depend on the state and the facts. Unknown age or an unknown guardian relationship is not consent. NIL Base asks for a parent review and a professional referral. It does not validate a signature.",
  },
  {
    id: "nil-base-not-an-approver",
    title: "NIL Base is not an official reviewer",
    organization: "NIL Base",
    jurisdiction: "Product",
    url: "https://nilbase.io/demo",
    effectiveDate: "2026-11-07",
    lastReviewed: GUIDANCE_LAST_REVIEWED,
    applicability: "Every NIL Base screen, including the public demo and authenticated workflow.",
    version: "Product boundary 2026-11-07",
    classification: "product_recommendation",
    statement:
      "NIL Base is not the NCAA, the College Sports Commission, NIL Go, the IRS, a school, or a law firm. Internal readiness is not official clearance. A status may say officially cleared only after an authorized user records the external reference and the evidence they relied on.",
  },
];

export function ruleById(id: string): RuleSource {
  const rule = RULE_SOURCES.find((item) => item.id === id);
  if (!rule) {
    throw new Error(`Unknown NIL rule source: ${id}`);
  }
  return rule;
}

# NIL industry pain points — reviewed November 7, 2026

This note connects operating problems to the checks NIL Base can actually perform. It is not legal advice, tax advice, or an official compliance determination. Source statements and classifications live in `NIL_RULE_SOURCE_REGISTER.md`.

NIL Base is not the NCAA, the College Sports Commission, NIL Go, the IRS, a school, or a law firm.

## How to read a recommendation

- A measurable product behavior is something a user can see change: a missing field, a checklist owner, a separate official-outcome record, or an audit event.
- Where a rule is division-specific, the product must say so. Division I NIL Go timing is not applied to high school, NAIA, Division II, Division III, or a current junior-college season.

## 1. Athletes

**Root causes**

- Offers arrive as texts or vague “we’ll figure out the posts later” notes. Cash, product, and bonuses are not added together.
- Athletes do not know which body governs them. A high-school permission is later mistaken for a college clearance.
- Division I athletes are told a deal is “submitted” inside a vendor tool and hear that as “NIL Go cleared it.”
- Disclosure, school marks, and what happens to the content after the term are left blank.
- International athletes are pushed toward U.S. paid posts without an immigration check.

**What NIL Base does**

- The public demo and the athlete pathway ask age band, jurisdiction, pathway, association, division, school, activity, whether a deal exists, and who is involved. They do not ask for a tax identifier.
- The deal check totals cash, noncash, and contingent value only when all three are present. A blank is not treated as zero.
- Division I deals at or above $600 show an internal weekday estimate and say it is not a NIL Go filing. Other pathways say the five-day rule is not applied.
- The athlete timeline shows open tasks, completed tasks, and recorded events, with the next owner named.
- If the guidance service is unavailable, the same fields can still be saved and reviewed by a person. No AI call is required.

**Measure:** completeness percent moves when a cited field is filled; a Division II profile does not receive a NIL Go deadline.

## 2. Parents and guardians

**Root causes**

- Parents are copied on emails but never given a defined review, especially for athletes under 18.
- A contact card is treated as permission to open an adult athlete’s contracts.
- Unknown age is quietly treated as consent.
- State rules for a minor’s contract and for athlete agents are not one national form.

**What NIL Base does**

- The California high-school demo gives the parent a review task and blocks a “complete” guardian state until someone records it.
- A real guardian login is allowed only when the user matches, `portalAuthorized` is true, the scope matches the athlete’s known age, and the date of birth is on file. Missing date of birth is a denial.
- A minor-guardian scope does not open an adult athlete’s record.
- The guardian page lists plain-language status, official outcome, and the counterparty. It does not approve the contract.

**Measure:** unit tests deny unknown age, a mismatched user, and an adult athlete opened with a minor-guardian scope.

## 3. Agencies and representatives

**Root causes**

- Representation terms, fees, and conflicts sit outside the deal file.
- Revisions happen in email, so the packet and the current terms diverge.
- Someone on the staff files, or appears to file, an official report without a stored reference.

**What NIL Base does**

- The demo representative role can answer a revision, and the response is stored in the simulated evidence packet and history.
- A representative fee without a conflict note raises a recordkeeping prompt. It does not decide agent registration.
- Existing deal revisions, reviewers, packets, and exports remain the system of record for authorized organizations.
- Official clearance cannot be saved without a reference, an evidence note, and an attestation. Repeating the same record does not create a second audit event.

**Measure:** a revision response appears in the packet; an official-clearance write without evidence is rejected.

## 4. Sports attorneys and legal teams

**Root causes**

- Drafts are compared from memory. Termination, image rights after the term, exclusivity, and dispute terms are missing.
- AI summaries are pasted into advice as if they were holdings.
- Teams need a portable file when the athlete changes advisors.

**What NIL Base does**

- Every warning names the field that triggered it and a source classification. The engine does not invent a clause that was not entered.
- AI, when a provider is configured in the existing worker, still requires human acceptance. The new pathway and demo do not call a model.
- The existing packet export remains the portable record. The demo packet is labeled simulated and is not written to an organization.

**Measure:** findings include `supportingField` and a source URL; the demo packet label contains “SIMULATED DEMO.”

## 5. Brands, sponsors, endorsers, and creators

**Root causes**

- Briefs name a vibe instead of a product, a deliverable, a usage window, and a disclosure.
- Product and services are omitted from the value and from the tax record.
- Teams assume a contract proves the activity is allowed.

**What NIL Base does**

- Scenario C starts from a fictional campaign brief and lets the brand edit deliverables, usage, and disclosure. Completeness moves with those fields.
- The disclosure checklist follows 16 CFR 255.5: say there is a material connection, put it where the audience will notice it, and do not turn a missing caption into a legal conclusion.
- Mock payment rows tell the user to keep cash and product records. They do not move money.
- No marketplace and no live payouts are added.

**Measure:** an empty disclosure plan remains an open finding; a payment row is labeled as a record, not a transfer.

## 6. Collectives, schools, nonprofits, and foundations

**Root causes**

- A collective or associated payer is assumed valid because a contract exists.
- School staff are asked to arrange a high-school endorsement, which CIF materials treat as a separate problem from a personal appearance with no school identity.
- Business purpose is “support the athlete” rather than a product or service sold to the public.

**What NIL Base does**

- Associated status is an explicit yes, no, or unknown. Unknown stays a missing review item for Division I.
- A short deliverable on an associated deal is flagged as a possible activation gap, with the CSC source. NIL Base does not decide the CSC result.
- California high-school deals that use school marks are flagged from the CIF Southern Section 2026-27 workshop. The athletic director remains the person who can speak for that school.
- Existing organization types and permissions are unchanged. Alumni Network stays behind its current flag and is not turned on by this work.

**Measure:** associated “unknown” is a finding on the Division I scenario; school-mark use is a finding on the California scenario.

## 7. Compliance and athletic-department officers

**Root causes**

- Queues mix internal drafting with official results.
- Reporting deadlines are copied from Division I onto every athlete.
- Outside reviewers ask for documents that are never tied back to the deal.
- Staff need an audit of who recorded an external reference.

**What NIL Base does**

- Internal deal status labels now say draft, internal review, needs information, internally ready, marked reported externally, revision in progress, and closed. “Marked reported externally” is explicitly not an official decision.
- A separate official outcome — not recorded, reported externally, external revision requested, officially cleared and verified, or not cleared — can be stored only with the evidence rules above.
- Fulfillment is an activity phase. Changing it does not rewrite historical deal status.
- The compliance queue shows the athlete, internal status, official outcome, the reporting sentence for that pathway, the weekday estimate when one exists, missing fields, and the source.
- Audit events are written for pathway saves, posture saves, official outcomes, activity phase, and guardian grants.

**Measure:** Division I and Division II profiles produce different reporting headlines; official clearance without attestation fails.

## What this release does not solve

- It does not file NIL Go, pay anyone, send email, or produce a PDF packet.
- It does not know every state high-school association, every school policy, or the NJCAA bylaw text. Those stay unknown until a primary source is added to the register.
- It does not calculate tax, financial aid, or a market rate.
- Holiday calendars and the CSC’s exact business-day count are not encoded. The weekday estimate is labeled as an estimate.

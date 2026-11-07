import { z } from "zod";

export const pathwayInputSchema = z.object({
  ageBand: z.enum(["UNDER_18", "EIGHTEEN_OR_OLDER", "UNKNOWN"]),
  jurisdiction: z.string().trim().min(2).max(40),
  pathway: z.enum(["HIGH_SCHOOL", "COLLEGE", "TRANSFER", "OTHER"]),
  governingBody: z.string().trim().min(2).max(80),
  division: z.string().trim().min(1).max(40),
  schoolName: z.string().trim().min(2).max(160),
  desiredActivity: z.string().trim().min(2).max(240),
  hasProposedDeal: z.boolean(),
  parentInvolved: z.boolean(),
  advisorInvolved: z.boolean(),
  complianceReviewerInvolved: z.boolean(),
});

export const postureInputSchema = z.object({
  cashAmount: z.number().min(0).nullable(),
  noncashValue: z.number().min(0).nullable(),
  contingentValue: z.number().min(0).nullable(),
  paymentTiming: z.string().max(240),
  deliverableSummary: z.string().max(2000),
  businessPurpose: z.string().max(2000),
  schoolAffiliation: z.enum(["unknown", "none", "uses_marks", "nonprofit_appearance"]),
  associatedEntity: z.enum(["unknown", "no", "yes"]),
  disclosurePlan: z.string().max(1000),
  productOrService: z.string().max(240),
  mediaUsage: z.string().max(1000),
  terminationTerms: z.string().max(1000),
  imageRightsAfter: z.string().max(1000),
  termLength: z.string().max(120),
  writtenTermsOnFile: z.boolean(),
  agreementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

export const officialOutcomeSchema = z.object({
  outcome: z.enum([
    "NOT_RECORDED",
    "REPORTED_EXTERNALLY",
    "EXTERNAL_REVISION_REQUESTED",
    "OFFICIALLY_CLEARED_VERIFIED",
    "NOT_CLEARED",
  ]),
  submissionReference: z.string().max(200),
  evidenceNote: z.string().max(4000),
  verifierAttestation: z.boolean(),
});

export const guardianGrantSchema = z.object({
  portalAuthorized: z.boolean(),
  accessScope: z.enum(["NONE", "MINOR_GUARDIAN", "ADULT_EXPLICIT"]),
});

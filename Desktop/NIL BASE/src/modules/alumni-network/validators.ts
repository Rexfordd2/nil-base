import { z } from "zod";
import {
  ACTIVITY_KINDS,
  LANE_KEYS,
  AUDIENCES,
  OPPORTUNITY_KINDS,
  PROGRAM_LEVELS,
  STATUSES,
  SUPPORTER_KINDS,
  isNilKind,
} from "./catalog";

const text = (max: number) => z.string().trim().min(1).max(max);
export const idSchema = z.string().uuid();
export const publicUrl = z
  .string()
  .trim()
  .max(2000)
  .url()
  .refine((value) => {
    try {
      const u = new URL(value);
      const h = u.hostname.toLowerCase();
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        !u.port &&
        !h.includes(":") &&
        !/^[0-9.]+$/.test(h) &&
        h.includes(".") &&
        !["localhost", "localhost.localdomain"].includes(h) &&
        ![".local", ".localhost", ".internal", ".test", ".invalid"].some((suffix) =>
          h.endsWith(suffix),
        )
      );
    } catch {
      return false;
    }
  }, "Use a public HTTPS address without credentials or a custom port.");
const optionalText = (max: number) =>
  z.preprocess((v) => (v === "" ? undefined : v), text(max).optional());
const optionalUrl = z.preprocess((v) => (v === "" ? undefined : v), publicUrl.optional());
const cents = z.number().int().min(1).max(1_000_000_000);
export const programSchema = z
  .object({
    name: text(160),
    institution: text(160),
    sport: text(80),
    jurisdiction: text(80),
    level: z.enum(PROGRAM_LEVELS),
    givingUrl: optionalUrl,
    recipientName: optionalText(160),
  })
  .strict();
export const givingVerificationSchema = z
  .object({
    givingUrl: publicUrl,
    recipientName: text(160),
    evidence: text(1500),
    confirmed: z.literal(true),
  })
  .strict();
export const supporterSchema = z
  .object({
    name: text(160),
    email: z.string().trim().email().max(254),
    kind: z.enum(SUPPORTER_KINDS),
    company: optionalText(160),
    expertise: optionalText(1000),
    relationshipNotes: text(1500),
    consentNote: text(1500),
    adultConfirmed: z.literal(true),
    preferredProgramIds: z
      .array(idSchema)
      .min(1)
      .max(20)
      .refine((ids) => new Set(ids).size === ids.length, "Select each program once."),
  })
  .strict();
export const opportunitySchema = z
  .object({
    programId: idSchema,
    supporterId: idSchema,
    kind: z.enum(OPPORTUNITY_KINDS),
    audience: z.enum(AUDIENCES),
    title: text(180),
    description: text(5000),
    location: optionalText(160),
    compensationCents: cents.optional(),
    compensationBasis: z.enum(["TOTAL", "HOURLY", "IN_KIND_ESTIMATE"]).optional(),
    externalUrl: optionalUrl,
    businessPurpose: optionalText(2000),
    deliverables: optionalText(2000),
  })
  .strict()
  .superRefine((v, ctx) => {
    if ((v.compensationCents !== undefined) !== (v.compensationBasis !== undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["compensationBasis"],
        message: "Enter both an amount and its basis, or leave both blank.",
      });
    }
    if (isNilKind(v.kind)) {
      if (!v.businessPurpose)
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["businessPurpose"],
          message: "Describe the commercial purpose.",
        });
      if (!v.deliverables)
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["deliverables"],
          message: "Describe the promised work and rights.",
        });
      if (v.audience === "PROGRAM")
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["audience"],
          message:
            "Athlete NIL agreements require an individual audience. Coordinate institution sponsorship separately.",
        });
      if (v.compensationBasis === "HOURLY")
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["compensationBasis"],
          message:
            "Use total proposed compensation or an in-kind estimate for a brand partnership.",
        });
    }
    if (v.kind === "PROGRAM_GIFT" && v.audience !== "PROGRAM") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audience"],
        message: "Program gifts must name the program as recipient, not an individual athlete.",
      });
    }
    if (["JOB", "INTERNSHIP", "MENTORSHIP"].includes(v.kind) && v.audience === "PROGRAM") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audience"],
        message: "Choose the people eligible for this career opportunity.",
      });
    }
  });
export const transitionSchema = z
  .object({
    id: idSchema,
    version: z.number().int().nonnegative(),
    status: z.enum(STATUSES),
    note: text(2000),
    policyReference: optionalText(2000),
    checklistConfirmed: z.boolean(),
  })
  .strict();
export const activitySchema = z
  .object({
    opportunityId: idSchema,
    kind: z.enum(ACTIVITY_KINDS),
    note: text(2500),
    participantId: idSchema.optional(),
    permissionConfirmed: z.boolean().default(false),
    amountCents: cents.optional(),
    evidenceUrl: optionalUrl,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.kind === "RECEIPT_RECORDED" && !v.evidenceUrl)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["evidenceUrl"],
        message: "Link to the recipient's receipt or supporting record.",
      });
    if (
      ["INTRODUCTION", "APPLICATION", "INTERVIEW", "PLACEMENT", "MENTOR_SESSION"].includes(
        v.kind,
      ) &&
      (!v.participantId || !v.permissionConfirmed)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["participantId"],
        message:
          "Select the participating adult contact and confirm permission to record this career or mentoring activity.",
      });
    }
    if (["PLEDGE", "RECEIPT_RECORDED"].includes(v.kind) && v.amountCents === undefined)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amountCents"],
        message: "Enter the documented amount.",
      });
  });
export const handoffSchema = z
  .object({
    opportunityId: idSchema,
    athleteId: idSchema,
    permissionNote: text(2000),
    permissionConfirmed: z.literal(true),
  })
  .strict();
export const filterSchema = z.object({
  q: z.string().trim().max(120).default(""),
  programId: idSchema.optional(),
  kind: z.enum(OPPORTUNITY_KINDS).optional(),
  status: z.enum(STATUSES).optional(),
  lane: z.enum(LANE_KEYS).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

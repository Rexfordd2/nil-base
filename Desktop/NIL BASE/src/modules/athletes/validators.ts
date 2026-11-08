/**
 * athletes — Zod validation schemas.
 * PRIVATE — do not import from outside this module.
 */
import { z } from "zod";
import { parseCalendarDate } from "@/lib/calendar-date";

export const ELIGIBILITY_STATUS_VALUES = [
  "ACTIVE",
  "TRANSFERRED",
  "GRADUATED",
  "EXHAUSTED",
] as const;

export const TRANSFER_TYPE_VALUES = ["PORTAL", "GRADUATE", "MEDICAL"] as const;

// Normalize empty strings from FormData to undefined before running zod.
const optionalString = (max: number) =>
  z
    .string()
    .max(max)
    .trim()
    .optional()
    .transform((v) => (v === "" ? undefined : v));

const optionalEmail = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === "" ? undefined : v))
  .pipe(z.string().email().optional());

const optionalDate = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.coerce.date().optional(),
);

function calendarDateInput(emptyValue: undefined | null) {
  return z.preprocess((value) => {
    if (value === "" || value === null || value === undefined) return emptyValue;
    if (value instanceof Date) return value;
    if (typeof value !== "string") return value;
    try {
      return parseCalendarDate(value);
    } catch {
      return value;
    }
  }, emptyValue === null ? z.date({ message: "Use a real calendar date." }).nullable() : z.date({ message: "Use a real calendar date." }).optional());
}

export const createAthleteSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(100).trim(),
  lastName: z.string().min(1, "Last name is required").max(100).trim(),
  sport: z.string().min(1, "Sport is required").max(100).trim(),
  position: optionalString(100),
  dateOfBirth: calendarDateInput(undefined),
  eligibilityStatus: z.enum(ELIGIBILITY_STATUS_VALUES, {
    errorMap: () => ({ message: "Select a valid eligibility status" }),
  }),
});

export const updateAthleteSchema = z.object({
  firstName: z.string().min(1).max(100).trim().optional(),
  lastName: z.string().min(1).max(100).trim().optional(),
  sport: z.string().min(1).max(100).trim().optional(),
  position: optionalString(100),
  dateOfBirth: calendarDateInput(null).optional(),
  eligibilityStatus: z.enum(ELIGIBILITY_STATUS_VALUES).optional(),
});

export const addSchoolHistorySchema = z.object({
  institution: z.string().min(1, "Institution is required").max(200).trim(),
  startDate: z.coerce.date({ required_error: "Start date is required" }),
  endDate: optionalDate,
  transferType: z.enum(TRANSFER_TYPE_VALUES).optional(),
  notes: optionalString(2000),
});

export const updateSchoolHistorySchema = z.object({
  institution: z.string().min(1).max(200).trim().optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z.coerce.date().nullable().optional(),
  ),
  transferType: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z.enum(TRANSFER_TYPE_VALUES).nullable().optional(),
  ),
  notes: z.preprocess(
    (v) => (v === "" ? null : v),
    z.string().max(2000).nullable().optional(),
  ),
});

export const addAthleteAdvisorSchema = z.object({
  name: z.string().min(1, "Name is required").max(200).trim(),
  relationship: z.string().min(1, "Relationship is required").max(100).trim(),
  contactEmail: optionalEmail,
  contactPhone: optionalString(20),
});

export const addAthleteGuardianSchema = z.object({
  name: z.string().min(1, "Name is required").max(200).trim(),
  relationship: z.string().min(1, "Relationship is required").max(100).trim(),
  contactEmail: optionalEmail,
  contactPhone: optionalString(20),
});

export const addAthleteNoteSchema = z.object({
  body: z.string().min(1, "Note body is required").max(5000).trim(),
});

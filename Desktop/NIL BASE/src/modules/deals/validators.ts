import { z } from "zod";

const DEAL_CATEGORIES = [
  "ENDORSEMENT",
  "APPEARANCE",
  "SOCIAL_MEDIA",
  "LICENSING",
  "ASSOCIATED_ENTITY",
  "OTHER",
] as const;

const COMPENSATION_STRUCTURES = [
  "FLAT_FEE",
  "ROYALTY",
  "EQUITY",
  "IN_KIND",
  "HYBRID",
] as const;

const DEAL_SOURCE_TAGS = [
  "EMAIL",
  "DM",
  "INTAKE_FORM",
  "DOCUMENT_UPLOAD",
  "MANUAL",
] as const;

const DEAL_STATUSES = [
  "DRAFT",
  "REVIEW",
  "NEEDS_INFO",
  "READY",
  "SUBMITTED",
  "REVISED",
  "CLOSED",
] as const;

const DELIVERABLE_STATES = ["PENDING", "COMPLETE", "WAIVED"] as const;

export const createDealSchema = z.object({
  athleteId: z.string().uuid(),
  title: z.string().min(1).max(200),
  category: z.enum(DEAL_CATEGORIES),
  counterpartyName: z.string().min(1).max(200),
  counterpartyType: z.string().max(100).optional(),
  compensationValue: z.number().positive().optional(),
  compensationStructure: z.enum(COMPENSATION_STRUCTURES).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  dueDate: z.coerce.date().optional(),
  sourceTag: z.enum(DEAL_SOURCE_TAGS),
});

export const updateDealSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  category: z.enum(DEAL_CATEGORIES).optional(),
  counterpartyName: z.string().min(1).max(200).optional(),
  counterpartyType: z.string().max(100).nullable().optional(),
  compensationValue: z.number().positive().nullable().optional(),
  compensationStructure: z.enum(COMPENSATION_STRUCTURES).nullable().optional(),
  startDate: z.coerce.date().nullable().optional(),
  endDate: z.coerce.date().nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  sourceTag: z.enum(DEAL_SOURCE_TAGS).optional(),
  assignedReviewerId: z.string().uuid().nullable().optional(),
  changeNote: z.string().max(500).optional(),
});

export const addDealPartySchema = z.object({
  name: z.string().min(1).max(200),
  role: z.string().min(1).max(100),
  email: z.string().email().optional(),
  phone: z.string().max(50).optional(),
  notes: z.string().max(1000).optional(),
});

export const addDeliverableSchema = z.object({
  title: z.string().min(1).max(300),
  dueDate: z.coerce.date().optional(),
});

export const updateDeliverableSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  dueDate: z.coerce.date().nullable().optional(),
  completionState: z.enum(DELIVERABLE_STATES).optional(),
});

export const transitionStatusSchema = z.object({
  toStatus: z.enum(DEAL_STATUSES),
  changeNote: z.string().max(500).optional(),
});

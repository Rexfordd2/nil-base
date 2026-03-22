"use server";

/**
 * deals — server actions.
 *
 * These are the only server-side mutation entry points for the deals domain.
 * Each action:
 * - Parses FormData.
 * - Calls the corresponding service function (which enforces auth/permissions).
 * - Returns ActionResult<T> matching the pattern used throughout the codebase.
 */
import { ValidationError, ForbiddenError, NotFoundError, InvalidTransitionError } from "@/lib/errors";
import { logger } from "@/lib/observability";
import type { ActionResult } from "@/modules/athletes/actions";
import {
  createDeal,
  updateDeal,
  addDealParty,
  addDeliverable,
  updateDeliverable,
  transitionDealStatus,
  runCompletenessCheck,
} from "./service";
import type {
  DealSummary,
  DealDetail,
  DealPartyRecord,
  DeliverableRecord,
  DealStatus,
  DealCategory,
  UpdateDealInput,
  UpdateDeliverableInput,
  DealSourceTag,
  CompensationStructure,
  DeliverableCompletionState,
  CompletenessResult,
} from "./types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fd(formData: FormData, key: string): string | undefined {
  const val = formData.get(key);
  if (typeof val !== "string" || val.trim() === "") return undefined;
  return val.trim();
}

function handleError<T>(err: unknown, context: string): ActionResult<T> {
  if (err instanceof ValidationError) {
    const result: ActionResult<T> = { error: err.message };
    if (err.fieldErrors !== undefined) result.fieldErrors = err.fieldErrors;
    return result;
  }
  if (err instanceof ForbiddenError) return { error: err.message };
  if (err instanceof NotFoundError) return { error: err.message };
  if (err instanceof InvalidTransitionError) return { error: err.message };
  logger.error(`deals.${context}: unexpected error`, {
    err: err instanceof Error ? err.message : String(err),
  });
  return { error: "An unexpected error occurred. Please try again." };
}

// ─── createDealAction ─────────────────────────────────────────────────────────

export async function createDealAction(
  orgId: string,
  athleteId: string,
  formData: FormData,
): Promise<ActionResult<DealSummary>> {
  try {
    const cvRaw = fd(formData, "compensationValue");
    const startDateRaw = fd(formData, "startDate");
    const endDateRaw = fd(formData, "endDate");
    const dueDateRaw = fd(formData, "dueDate");
    const input: Parameters<typeof createDeal>[0] = {
      orgId,
      athleteId,
      title: fd(formData, "title") ?? "",
      category: (fd(formData, "category") ?? "OTHER") as DealCategory,
      counterpartyName: fd(formData, "counterpartyName") ?? "",
      sourceTag: (fd(formData, "sourceTag") ?? "MANUAL") as DealSourceTag,
    };
    const counterpartyType = fd(formData, "counterpartyType");
    if (counterpartyType !== undefined) input.counterpartyType = counterpartyType;
    if (cvRaw !== undefined) input.compensationValue = Number(cvRaw);
    const compStruct = fd(formData, "compensationStructure");
    if (compStruct !== undefined) input.compensationStructure = compStruct as CompensationStructure;
    if (startDateRaw !== undefined) input.startDate = new Date(startDateRaw);
    if (endDateRaw !== undefined) input.endDate = new Date(endDateRaw);
    if (dueDateRaw !== undefined) input.dueDate = new Date(dueDateRaw);
    const deal = await createDeal(input);
    return { data: deal };
  } catch (err) {
    return handleError<DealSummary>(err, "createDealAction");
  }
}

// ─── updateDealAction ─────────────────────────────────────────────────────────

export async function updateDealAction(
  orgId: string,
  dealId: string,
  formData: FormData,
): Promise<ActionResult<DealDetail>> {
  try {
    const input: UpdateDealInput = {};
    const title = fd(formData, "title");
    if (title !== undefined) input.title = title;
    const category = fd(formData, "category");
    if (category !== undefined) input.category = category as DealCategory;
    const counterpartyName = fd(formData, "counterpartyName");
    if (counterpartyName !== undefined) input.counterpartyName = counterpartyName;
    const counterpartyType = formData.get("counterpartyType");
    if (counterpartyType !== null) input.counterpartyType = counterpartyType as string || null;
    const cvRaw = formData.get("compensationValue");
    if (cvRaw !== null) input.compensationValue = cvRaw ? Number(cvRaw) : null;
    const compStruct = formData.get("compensationStructure");
    if (compStruct !== null) input.compensationStructure = (compStruct as string) ? (compStruct as CompensationStructure) : null;
    const startDateRaw = formData.get("startDate");
    if (startDateRaw !== null) input.startDate = startDateRaw ? new Date(startDateRaw as string) : null;
    const endDateRaw = formData.get("endDate");
    if (endDateRaw !== null) input.endDate = endDateRaw ? new Date(endDateRaw as string) : null;
    const dueDateRaw = formData.get("dueDate");
    if (dueDateRaw !== null) input.dueDate = dueDateRaw ? new Date(dueDateRaw as string) : null;
    const sourceTag = fd(formData, "sourceTag");
    if (sourceTag !== undefined) input.sourceTag = sourceTag as DealSourceTag;
    const changeNote = fd(formData, "changeNote");
    if (changeNote !== undefined) input.changeNote = changeNote;
    const deal = await updateDeal(orgId, dealId, input);
    return { data: deal };
  } catch (err) {
    return handleError<DealDetail>(err, "updateDealAction");
  }
}

// ─── addDealPartyAction ───────────────────────────────────────────────────────

export async function addDealPartyAction(
  orgId: string,
  dealId: string,
  formData: FormData,
): Promise<ActionResult<DealPartyRecord>> {
  try {
    const input: Parameters<typeof addDealParty>[0] = {
      orgId,
      dealId,
      name: fd(formData, "name") ?? "",
      role: fd(formData, "role") ?? "",
    };
    const email = fd(formData, "email");
    if (email !== undefined) input.email = email;
    const phone = fd(formData, "phone");
    if (phone !== undefined) input.phone = phone;
    const notes = fd(formData, "notes");
    if (notes !== undefined) input.notes = notes;
    const party = await addDealParty(input);
    return { data: party };
  } catch (err) {
    return handleError<DealPartyRecord>(err, "addDealPartyAction");
  }
}

// ─── addDeliverableAction ─────────────────────────────────────────────────────

export async function addDeliverableAction(
  orgId: string,
  dealId: string,
  formData: FormData,
): Promise<ActionResult<DeliverableRecord>> {
  try {
    const input: Parameters<typeof addDeliverable>[0] = {
      orgId,
      dealId,
      title: fd(formData, "title") ?? "",
    };
    const dueDateRaw = fd(formData, "dueDate");
    if (dueDateRaw !== undefined) input.dueDate = new Date(dueDateRaw);
    const deliverable = await addDeliverable(input);
    return { data: deliverable };
  } catch (err) {
    return handleError<DeliverableRecord>(err, "addDeliverableAction");
  }
}

// ─── updateDeliverableAction ──────────────────────────────────────────────────

export async function updateDeliverableAction(
  orgId: string,
  deliverableId: string,
  formData: FormData,
): Promise<ActionResult<DeliverableRecord>> {
  try {
    const input: UpdateDeliverableInput = {};
    const completionState = fd(formData, "completionState");
    if (completionState !== undefined) input.completionState = completionState as DeliverableCompletionState;
    const title = fd(formData, "title");
    if (title !== undefined) input.title = title;
    const dueDateRaw = formData.get("dueDate");
    if (dueDateRaw !== null) input.dueDate = dueDateRaw ? new Date(dueDateRaw as string) : null;
    const deliverable = await updateDeliverable(orgId, deliverableId, input);
    return { data: deliverable };
  } catch (err) {
    return handleError<DeliverableRecord>(err, "updateDeliverableAction");
  }
}

// ─── transitionDealStatusAction ───────────────────────────────────────────────

export async function transitionDealStatusAction(
  orgId: string,
  dealId: string,
  formData: FormData,
): Promise<ActionResult<DealSummary>> {
  try {
    const toStatus = fd(formData, "toStatus") as DealStatus;
    const changeNote = fd(formData, "changeNote");
    const deal = await transitionDealStatus(orgId, dealId, toStatus, changeNote);
    return { data: deal };
  } catch (err) {
    return handleError<DealSummary>(err, "transitionDealStatusAction");
  }
}

// ─── runCompletenessCheckAction ───────────────────────────────────────────────

export async function runCompletenessCheckAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<CompletenessResult>> {
  try {
    const result = await runCompletenessCheck(orgId, dealId);
    return { data: result };
  } catch (err) {
    return handleError<CompletenessResult>(err, "runCompletenessCheckAction");
  }
}
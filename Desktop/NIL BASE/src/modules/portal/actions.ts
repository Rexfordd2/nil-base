"use server";

/**
 * portal — server actions.
 * Operator-facing and athlete-facing actions live here.
 * Every action validates input, calls the service, and returns ActionResult.
 */
import { ValidationError, ForbiddenError, NotFoundError, ServiceError } from "@/lib/errors";
import { logger } from "@/lib/observability";
import type { ActionResult } from "@/modules/athletes/actions";
import {
  createMissingItemTask,
  listAthleteTasks,
  listSubmittedEvidenceForDeal,
  getAthletePortalContext,
  submitMissingItemEvidence,
  approveAthleteAction,
  rejectAthleteSubmission,
  markTaskSatisfied,
} from "./service";
import type {
  PortalTaskRecord,
  PortalTaskSummary,
  AthletePortalContext,
  CreateMissingItemTaskInput,
  EvidenceSubmission,
} from "./types";

function handleError<T>(err: unknown, context: string): ActionResult<T> {
  if (err instanceof ValidationError) {
    const result: ActionResult<T> = { error: err.message };
    if (err.fieldErrors !== undefined) result.fieldErrors = err.fieldErrors;
    return result;
  }
  if (err instanceof ForbiddenError) return { error: err.message };
  if (err instanceof NotFoundError) return { error: err.message };
  if (err instanceof ServiceError) return { error: err.message };
  logger.error(`portal.${context}: unexpected error`, {
    err: err instanceof Error ? err.message : String(err),
  });
  return { error: "An unexpected error occurred. Please try again." };
}

// ─── Operator actions ─────────────────────────────────────────────────────────

export async function createMissingItemTaskAction(
  input: CreateMissingItemTaskInput,
): Promise<ActionResult<PortalTaskRecord>> {
  try {
    const task = await createMissingItemTask(input);
    return { data: task };
  } catch (err) {
    return handleError<PortalTaskRecord>(err, "createMissingItemTaskAction");
  }
}

export async function listSubmittedEvidenceAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<PortalTaskSummary[]>> {
  try {
    const tasks = await listSubmittedEvidenceForDeal(orgId, dealId);
    return { data: tasks };
  } catch (err) {
    return handleError<PortalTaskSummary[]>(err, "listSubmittedEvidenceAction");
  }
}

export async function rejectAthleteSubmissionAction(
  orgId: string,
  taskId: string,
  dealId: string,
  rejectionReason: string,
): Promise<ActionResult<PortalTaskRecord>> {
  try {
    const task = await rejectAthleteSubmission(orgId, taskId, dealId, rejectionReason);
    return { data: task };
  } catch (err) {
    return handleError<PortalTaskRecord>(err, "rejectAthleteSubmissionAction");
  }
}

export async function markTaskSatisfiedAction(
  orgId: string,
  taskId: string,
): Promise<ActionResult<PortalTaskRecord>> {
  try {
    const task = await markTaskSatisfied(orgId, taskId);
    return { data: task };
  } catch (err) {
    return handleError<PortalTaskRecord>(err, "markTaskSatisfiedAction");
  }
}

// ─── Athlete actions ──────────────────────────────────────────────────────────

export async function getAthletePortalContextAction(
  orgId: string,
): Promise<ActionResult<AthletePortalContext>> {
  try {
    const ctx = await getAthletePortalContext(orgId);
    return { data: ctx };
  } catch (err) {
    return handleError<AthletePortalContext>(err, "getAthletePortalContextAction");
  }
}

export async function listAthleteTasksAction(
  orgId: string,
): Promise<ActionResult<PortalTaskSummary[]>> {
  try {
    const tasks = await listAthleteTasks(orgId);
    return { data: tasks };
  } catch (err) {
    return handleError<PortalTaskSummary[]>(err, "listAthleteTasksAction");
  }
}

export async function submitMissingItemEvidenceAction(
  orgId: string,
  taskId: string,
  dealId: string,
  filename: string,
  mimeType: string,
  sizeBytes: number,
): Promise<ActionResult<EvidenceSubmission>> {
  try {
    const result = await submitMissingItemEvidence(orgId, {
      taskId,
      dealId,
      filename,
      mimeType,
      sizeBytes,
    });
    return { data: result };
  } catch (err) {
    return handleError<EvidenceSubmission>(err, "submitMissingItemEvidenceAction");
  }
}

export async function approveAthleteActionAction(
  orgId: string,
  taskId: string,
  dealId: string,
): Promise<ActionResult<PortalTaskRecord>> {
  try {
    const task = await approveAthleteAction(orgId, taskId, dealId);
    return { data: task };
  } catch (err) {
    return handleError<PortalTaskRecord>(err, "approveAthleteActionAction");
  }
}

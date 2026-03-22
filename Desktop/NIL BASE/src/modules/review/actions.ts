"use server";

/**
 * review — server actions.
 *
 * Each action:
 * - Parses FormData.
 * - Calls the corresponding service function (which enforces auth/permissions).
 * - Returns ActionResult<T> matching the pattern used throughout the codebase.
 */
import { ValidationError, ForbiddenError, NotFoundError, InvalidTransitionError } from "@/lib/errors";
import { logger } from "@/lib/observability";
import type { ActionResult } from "@/modules/athletes/actions";
import {
  assignReviewerToDeal,
  createRiskIssue,
  updateRiskIssue,
  resolveRiskIssue,
  dismissRiskIssue,
  listRiskIssuesForDeal,
  getDealReviewState,
} from "./service";
import type {
  RiskIssueRecord,
  DealReviewState,
  RiskSeverity,
  RiskIssueStatus,
  UpdateRiskIssueInput,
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
  logger.error(`review.${context}: unexpected error`, {
    err: err instanceof Error ? err.message : String(err),
  });
  return { error: "An unexpected error occurred. Please try again." };
}

// ─── assignReviewerAction ─────────────────────────────────────────────────────

export async function assignReviewerAction(
  orgId: string,
  dealId: string,
  formData: FormData,
): Promise<ActionResult<void>> {
  try {
    const reviewerUserId = fd(formData, "reviewerUserId") ?? null;
    await assignReviewerToDeal({ orgId, dealId, reviewerUserId });
    return { data: undefined };
  } catch (err) {
    return handleError<void>(err, "assignReviewerAction");
  }
}

// ─── createRiskIssueAction ────────────────────────────────────────────────────

export async function createRiskIssueAction(
  orgId: string,
  dealId: string,
  formData: FormData,
): Promise<ActionResult<RiskIssueRecord>> {
  try {
    const input: Parameters<typeof createRiskIssue>[0] = {
      orgId,
      dealId,
      type: fd(formData, "type") ?? "",
      severity: (fd(formData, "severity") ?? "MEDIUM") as RiskSeverity,
    };
    const note = fd(formData, "note");
    if (note !== undefined) input.note = note;
    const reviewerUserId = fd(formData, "reviewerUserId");
    if (reviewerUserId !== undefined) input.reviewerUserId = reviewerUserId;
    const issue = await createRiskIssue(input);
    return { data: issue };
  } catch (err) {
    return handleError<RiskIssueRecord>(err, "createRiskIssueAction");
  }
}

// ─── updateRiskIssueAction ────────────────────────────────────────────────────

export async function updateRiskIssueAction(
  orgId: string,
  issueId: string,
  formData: FormData,
): Promise<ActionResult<RiskIssueRecord>> {
  try {
    const input: UpdateRiskIssueInput = { orgId, issueId };
    const type = fd(formData, "type");
    if (type !== undefined) input.type = type;
    const severity = fd(formData, "severity");
    if (severity !== undefined) input.severity = severity as RiskSeverity;
    const status = fd(formData, "status");
    if (status !== undefined) input.status = status as RiskIssueStatus;
    const note = fd(formData, "note");
    if (note !== undefined) input.note = note;
    const resolutionNote = fd(formData, "resolutionNote");
    if (resolutionNote !== undefined) input.resolutionNote = resolutionNote;
    const issue = await updateRiskIssue(input);
    return { data: issue };
  } catch (err) {
    return handleError<RiskIssueRecord>(err, "updateRiskIssueAction");
  }
}

// ─── resolveRiskIssueAction ───────────────────────────────────────────────────

export async function resolveRiskIssueAction(
  orgId: string,
  issueId: string,
  formData: FormData,
): Promise<ActionResult<RiskIssueRecord>> {
  try {
    const issue = await resolveRiskIssue({
      orgId,
      issueId,
      resolutionNote: fd(formData, "resolutionNote") ?? "",
    });
    return { data: issue };
  } catch (err) {
    return handleError<RiskIssueRecord>(err, "resolveRiskIssueAction");
  }
}

// ─── dismissRiskIssueAction ───────────────────────────────────────────────────

export async function dismissRiskIssueAction(
  orgId: string,
  issueId: string,
  formData: FormData,
): Promise<ActionResult<RiskIssueRecord>> {
  try {
    const input: Parameters<typeof dismissRiskIssue>[0] = { orgId, issueId };
    const resolutionNote = fd(formData, "resolutionNote");
    if (resolutionNote !== undefined) input.resolutionNote = resolutionNote;
    const issue = await dismissRiskIssue(input);
    return { data: issue };
  } catch (err) {
    return handleError<RiskIssueRecord>(err, "dismissRiskIssueAction");
  }
}

// ─── getDealReviewStateAction ─────────────────────────────────────────────────

export async function getDealReviewStateAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<DealReviewState>> {
  try {
    const state = await getDealReviewState(orgId, dealId);
    return { data: state };
  } catch (err) {
    return handleError<DealReviewState>(err, "getDealReviewStateAction");
  }
}

// ─── listRiskIssuesAction ─────────────────────────────────────────────────────

export async function listRiskIssuesAction(
  orgId: string,
  dealId: string,
): Promise<ActionResult<RiskIssueRecord[]>> {
  try {
    const issues = await listRiskIssuesForDeal(orgId, dealId);
    return { data: issues };
  } catch (err) {
    return handleError<RiskIssueRecord[]>(err, "listRiskIssuesAction");
  }
}

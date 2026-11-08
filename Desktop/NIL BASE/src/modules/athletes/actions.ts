"use server";

/**
 * athletes — server actions.
 *
 * These are the only server-side mutation entry points for the athletes domain.
 * Each action:
 * - Parses FormData.
 * - Calls the corresponding service function (which enforces auth/permissions).
 * - Returns ActionResult<T> matching the pattern used throughout the codebase.
 */
import { parseCalendarDate } from "@/lib/calendar-date";
import { ValidationError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { logger } from "@/lib/observability";
import type { EligibilityStatus, TransferType } from "./types";
import {
  createAthlete,
  updateAthlete,
  addSchoolHistoryEntry,
  updateSchoolHistoryEntry,
  addAthleteAdvisor,
  addAthleteGuardian,
  linkAthletePortalLogin,
  addAthleteNote,
} from "./service";
import type {
  AthleteSummary,
  SchoolHistoryRecord,
  AdvisorRecord,
  GuardianRecord,
  AthleteNoteRecord,
} from "./types";

export interface ActionResult<T> {
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Normalize empty string from FormData to undefined. */
function fd(formData: FormData, key: string): string | undefined {
  const val = formData.get(key);
  if (typeof val !== "string" || val.trim() === "") return undefined;
  return val.trim();
}

function handleError<T>(
  err: unknown,
  context: string,
): ActionResult<T> {
  if (err instanceof ValidationError) {
    const result: ActionResult<T> = { error: err.message };
    if (err.fieldErrors !== undefined) result.fieldErrors = err.fieldErrors;
    return result;
  }
  if (err instanceof ForbiddenError) {
    return { error: err.message };
  }
  if (err instanceof NotFoundError) {
    return { error: err.message };
  }
  logger.error(`athletes.${context}: unexpected error`, {
    err: err instanceof Error ? err.message : String(err),
  });
  return { error: "An unexpected error occurred. Please try again." };
}

// ─── createAthleteAction ──────────────────────────────────────────────────────

export async function createAthleteAction(
  orgId: string,
  formData: FormData,
): Promise<ActionResult<AthleteSummary>> {
  try {
    const createInput: Parameters<typeof createAthlete>[0] = {
      orgId,
      firstName: fd(formData, "firstName") ?? "",
      lastName: fd(formData, "lastName") ?? "",
      sport: fd(formData, "sport") ?? "",
      eligibilityStatus:
        (fd(formData, "eligibilityStatus") as EligibilityStatus) ?? "ACTIVE",
    };
    const positionVal = fd(formData, "position");
    if (positionVal !== undefined) createInput.position = positionVal;
    const dobVal = fd(formData, "dateOfBirth");
    if (dobVal !== undefined) {
      try {
        createInput.dateOfBirth = parseCalendarDate(dobVal);
      } catch (error) {
        return { error: error instanceof Error ? error.message : "Use a real calendar date." };
      }
    }
    const athlete = await createAthlete(createInput);
    return { data: athlete };
  } catch (err) {
    return handleError<AthleteSummary>(err, "createAthleteAction");
  }
}

// ─── updateAthleteAction ──────────────────────────────────────────────────────

export async function updateAthleteAction(
  orgId: string,
  athleteId: string,
  formData: FormData,
): Promise<ActionResult<AthleteSummary>> {
  try {
    const updateInput: Parameters<typeof updateAthlete>[2] = {};
    const fn = fd(formData, "firstName");
    if (fn !== undefined) updateInput.firstName = fn;
    const ln = fd(formData, "lastName");
    if (ln !== undefined) updateInput.lastName = ln;
    const sp = fd(formData, "sport");
    if (sp !== undefined) updateInput.sport = sp;
    // position: empty string clears to null, value sets it
    const rawPos = formData.get("position");
    if (typeof rawPos === "string") {
      updateInput.position = rawPos.trim() === "" ? null : rawPos.trim();
    }
    const dobRaw = fd(formData, "dateOfBirth");
    if (dobRaw) {
      try {
        updateInput.dateOfBirth = parseCalendarDate(dobRaw);
      } catch (error) {
        return { error: error instanceof Error ? error.message : "Use a real calendar date." };
      }
    } else {
      updateInput.dateOfBirth = null;
    }
    const es = fd(formData, "eligibilityStatus") as EligibilityStatus | undefined;
    if (es !== undefined) updateInput.eligibilityStatus = es;
    const athlete = await updateAthlete(orgId, athleteId, updateInput);
    return { data: athlete };
  } catch (err) {
    return handleError<AthleteSummary>(err, "updateAthleteAction");
  }
}

// ─── addSchoolHistoryAction ───────────────────────────────────────────────────

export async function addSchoolHistoryAction(
  orgId: string,
  athleteId: string,
  formData: FormData,
): Promise<ActionResult<SchoolHistoryRecord>> {
  try {
    const startDateRaw = fd(formData, "startDate");
    const endDateRaw = fd(formData, "endDate");
    const shInput: Parameters<typeof addSchoolHistoryEntry>[0] = {
      orgId,
      athleteId,
      institution: fd(formData, "institution") ?? "",
      startDate: startDateRaw ? new Date(startDateRaw) : new Date(),
    };
    if (endDateRaw !== undefined) shInput.endDate = new Date(endDateRaw);
    const ttRaw = fd(formData, "transferType") as TransferType | undefined;
    if (ttRaw !== undefined) shInput.transferType = ttRaw;
    const notesRaw = fd(formData, "notes");
    if (notesRaw !== undefined) shInput.notes = notesRaw;
    const record = await addSchoolHistoryEntry(shInput);
    return { data: record };
  } catch (err) {
    return handleError<SchoolHistoryRecord>(err, "addSchoolHistoryAction");
  }
}

// ─── updateSchoolHistoryAction ────────────────────────────────────────────────

export async function updateSchoolHistoryAction(
  orgId: string,
  athleteId: string,
  schoolHistoryId: string,
  formData: FormData,
): Promise<ActionResult<SchoolHistoryRecord>> {
  try {
    const startDateRaw = fd(formData, "startDate");
    const endDateRaw = fd(formData, "endDate");
    const transferTypeRaw = fd(formData, "transferType");
    const shUpdInput: Parameters<typeof updateSchoolHistoryEntry>[3] = {};
    const inst = fd(formData, "institution");
    if (inst !== undefined) shUpdInput.institution = inst;
    if (startDateRaw !== undefined) shUpdInput.startDate = new Date(startDateRaw);
    shUpdInput.endDate = endDateRaw ? new Date(endDateRaw) : null;
    shUpdInput.transferType = transferTypeRaw
      ? (transferTypeRaw as TransferType)
      : null;
    shUpdInput.notes = fd(formData, "notes") ?? null;
    const record = await updateSchoolHistoryEntry(
      orgId,
      athleteId,
      schoolHistoryId,
      shUpdInput,
    );
    return { data: record };
  } catch (err) {
    return handleError<SchoolHistoryRecord>(err, "updateSchoolHistoryAction");
  }
}

// ─── addAthleteAdvisorAction ──────────────────────────────────────────────────

export async function addAthleteAdvisorAction(
  orgId: string,
  athleteId: string,
  formData: FormData,
): Promise<ActionResult<AdvisorRecord>> {
  try {
    const advInput: Parameters<typeof addAthleteAdvisor>[0] = {
      orgId,
      athleteId,
      name: fd(formData, "name") ?? "",
      relationship: fd(formData, "relationship") ?? "",
    };
    const ce1 = fd(formData, "contactEmail");
    if (ce1 !== undefined) advInput.contactEmail = ce1;
    const cp1 = fd(formData, "contactPhone");
    if (cp1 !== undefined) advInput.contactPhone = cp1;
    const record = await addAthleteAdvisor(advInput);
    return { data: record };
  } catch (err) {
    return handleError<AdvisorRecord>(err, "addAthleteAdvisorAction");
  }
}

// ─── addAthleteGuardianAction ─────────────────────────────────────────────────

export async function addAthleteGuardianAction(
  orgId: string,
  athleteId: string,
  formData: FormData,
): Promise<ActionResult<GuardianRecord>> {
  try {
    const grdInput: Parameters<typeof addAthleteGuardian>[0] = {
      orgId,
      athleteId,
      name: fd(formData, "name") ?? "",
      relationship: fd(formData, "relationship") ?? "",
    };
    const ce2 = fd(formData, "contactEmail");
    if (ce2 !== undefined) grdInput.contactEmail = ce2;
    const cp2 = fd(formData, "contactPhone");
    if (cp2 !== undefined) grdInput.contactPhone = cp2;
    const record = await addAthleteGuardian(grdInput);
    return { data: record };
  } catch (err) {
    return handleError<GuardianRecord>(err, "addAthleteGuardianAction");
  }
}

export async function linkAthletePortalLoginAction(
  orgId: string,
  athleteId: string,
  formData: FormData,
): Promise<ActionResult<{ linked: true }>> {
  try {
    await linkAthletePortalLogin(orgId, athleteId, fd(formData, "email") ?? "");
    return { data: { linked: true } };
  } catch (err) {
    return handleError<{ linked: true }>(err, "linkAthletePortalLoginAction");
  }
}

// ─── addAthleteNoteAction ─────────────────────────────────────────────────────

export async function addAthleteNoteAction(
  orgId: string,
  athleteId: string,
  formData: FormData,
): Promise<ActionResult<AthleteNoteRecord>> {
  try {
    const record = await addAthleteNote({
      orgId,
      athleteId,
      body: fd(formData, "body") ?? "",
    });
    return { data: record };
  } catch (err) {
    return handleError<AthleteNoteRecord>(err, "addAthleteNoteAction");
  }
}

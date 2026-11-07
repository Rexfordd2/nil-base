"use server";

import { ForbiddenError, NotFoundError, UnauthenticatedError, ValidationError } from "@/lib/errors";
import {
  grantGuardianAccess,
  recordOfficialOutcome,
  saveOwnPathway,
  savePostureForDeal,
  setActivityPhase,
} from "./service";
import type { StoredPathway } from "./map";

export interface ActionResult<T> {
  data?: T;
  error?: string;
}

function failed(error: unknown): ActionResult<never> {
  if (error instanceof ValidationError || error instanceof ForbiddenError || error instanceof NotFoundError || error instanceof UnauthenticatedError) {
    return { error: error.message };
  }
  return { error: "The change could not be saved." };
}

export async function saveOwnPathwayAction(orgId: string, input: StoredPathway): Promise<ActionResult<{ id: string }>> {
  try {
    const saved = await saveOwnPathway(orgId, input);
    return { data: { id: saved.id } };
  } catch (error) {
    return failed(error);
  }
}

export async function savePostureAction(orgId: string, dealId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const saved = await savePostureForDeal(orgId, dealId, input);
    return { data: { id: saved.id } };
  } catch (error) {
    return failed(error);
  }
}

export async function recordOfficialOutcomeAction(
  orgId: string,
  dealId: string,
  input: {
    outcome: "NOT_RECORDED" | "REPORTED_EXTERNALLY" | "EXTERNAL_REVISION_REQUESTED" | "OFFICIALLY_CLEARED_VERIFIED" | "NOT_CLEARED";
    submissionReference: string;
    evidenceNote: string;
    verifierAttestation: boolean;
  },
): Promise<ActionResult<{ id: string }>> {
  try {
    const saved = await recordOfficialOutcome(orgId, dealId, input);
    return { data: { id: saved.id } };
  } catch (error) {
    return failed(error);
  }
}

export async function setActivityPhaseAction(
  orgId: string,
  dealId: string,
  phase: "INTAKE" | "FULFILLMENT" | "CLOSED",
): Promise<ActionResult<{ id: string }>> {
  try {
    const saved = await setActivityPhase(orgId, dealId, phase);
    return { data: { id: saved.id } };
  } catch (error) {
    return failed(error);
  }
}

export async function grantGuardianAccessAction(
  orgId: string,
  athleteId: string,
  guardianId: string,
  input: { portalAuthorized: boolean; accessScope: "NONE" | "MINOR_GUARDIAN" | "ADULT_EXPLICIT" },
): Promise<ActionResult<typeof input>> {
  try {
    const saved = await grantGuardianAccess(orgId, athleteId, guardianId, input);
    return { data: saved };
  } catch (error) {
    return failed(error);
  }
}

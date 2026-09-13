"use server";

import { updateSupporter } from "./supporters";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isAppError, ValidationError } from "@/lib/errors";
import { requireActiveOrganization } from "@/modules/orgs";
import {
  archiveSupporter,
  createOpportunity,
  createProgram,
  createSupporter,
  handoffToDeal,
  recordActivity,
  reviseOpportunity,
  transitionOpportunity,
  verifyGivingDestination,
} from "./service";

export interface NetworkActionState {
  error?: string;
  success?: string;
  id?: string;
  dealUrl?: string;
}
function value(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}
function money(fd: FormData, key: string): number | undefined {
  const raw = value(fd, key);
  if (!raw) return undefined;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(raw))
    throw new ValidationError(
      "Enter a positive dollar amount with no more than two decimal places.",
    );
  const [whole = "0", fraction = ""] = raw.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
async function run(
  work: (orgId: string) => Promise<NetworkActionState>,
): Promise<NetworkActionState> {
  try {
    const { orgId } = await requireActiveOrganization();
    const result = await work(orgId);
    revalidatePath("/dashboard/alumni-network", "layout");
    return result;
  } catch (error) {
    if (isAppError(error)) return { error: error.message };
    if (error instanceof z.ZodError)
      return { error: "Some details are invalid. Check the form and try again." };
    const code =
      typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    if (code === "P2002")
      return { error: "This record already exists. Refresh and open the existing record." };
    if (code === "P2034")
      return { error: "Another change happened at the same time. Refresh and try again." };
    return {
      error:
        "The change could not be saved. Refresh and try again. Nothing was confirmed as completed.",
    };
  }
}
export async function createProgramAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    await createProgram(orgId, {
      name: value(fd, "name"),
      institution: value(fd, "institution"),
      sport: value(fd, "sport"),
      jurisdiction: value(fd, "jurisdiction"),
      level: value(fd, "level"),
      givingUrl: value(fd, "givingUrl"),
      recipientName: value(fd, "recipientName"),
    });
    return { success: "Program saved." };
  });
}
function supporterInput(fd: FormData) {
  return {
    name: value(fd, "name"),
    email: value(fd, "email"),
    kind: value(fd, "kind"),
    company: value(fd, "company"),
    expertise: value(fd, "expertise"),
    relationshipNotes: value(fd, "relationshipNotes"),
    consentNote: value(fd, "consentNote"),
    adultConfirmed: value(fd, "adultConfirmed") === "on",
    preferredProgramIds: fd.getAll("preferredProgramIds"),
  };
}
export async function createSupporterAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    await createSupporter(orgId, supporterInput(fd));
    return { success: "Contact saved." };
  });
}
export async function updateSupporterAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    await updateSupporter(orgId, value(fd, "id"), Number(value(fd, "version")), supporterInput(fd));
    return { success: "Contact and preferences updated." };
  });
}
function opportunityInput(fd: FormData) {
  const amount = money(fd, "amount");
  return {
    programId: value(fd, "programId"),
    supporterId: value(fd, "supporterId"),
    kind: value(fd, "kind"),
    audience: value(fd, "audience"),
    title: value(fd, "title"),
    description: value(fd, "description"),
    location: value(fd, "location"),
    externalUrl: value(fd, "externalUrl"),
    businessPurpose: value(fd, "businessPurpose"),
    deliverables: value(fd, "deliverables"),
    ...(amount !== undefined ? { compensationCents: amount } : {}),
    ...(value(fd, "compensationBasis")
      ? { compensationBasis: value(fd, "compensationBasis") }
      : {}),
  };
}
export async function reviseOpportunityAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    await reviseOpportunity(
      orgId,
      value(fd, "id"),
      Number(value(fd, "version")),
      opportunityInput(fd),
    );
    return { success: "Revision saved. Submit it for review when complete." };
  });
}
export async function createOpportunityAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    const row = await createOpportunity(orgId, opportunityInput(fd));
    return { success: "Draft opportunity saved.", id: row.id };
  });
}
export async function transitionOpportunityAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    await transitionOpportunity(orgId, {
      id: value(fd, "id"),
      version: Number(value(fd, "version")),
      status: value(fd, "status"),
      note: value(fd, "note"),
      policyReference: value(fd, "policyReference"),
      checklistConfirmed: value(fd, "checklistConfirmed") === "on",
    });
    return { success: "Review status saved." };
  });
}
export async function recordActivityAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    const amount = money(fd, "amount");
    await recordActivity(orgId, {
      opportunityId: value(fd, "id"),
      kind: value(fd, "kind"),
      note: value(fd, "note"),
      evidenceUrl: value(fd, "evidenceUrl"),
      permissionConfirmed: value(fd, "permissionConfirmed") === "on",
      ...(value(fd, "participantId") ? { participantId: value(fd, "participantId") } : {}),
      ...(amount !== undefined ? { amountCents: amount } : {}),
    });
    return {
      success: "Activity recorded. This entry does not send a message or execute a payment.",
    };
  });
}
export async function verifyGivingAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    await verifyGivingDestination(orgId, value(fd, "id"), {
      givingUrl: value(fd, "givingUrl"),
      recipientName: value(fd, "recipientName"),
      evidence: value(fd, "evidence"),
      confirmed: value(fd, "confirmed") === "on",
    });
    return { success: "Giving destination verification recorded." };
  });
}
export async function archiveSupporterAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    await archiveSupporter(orgId, value(fd, "id"), value(fd, "note"));
    return { success: "Supporter archived and removed from new coordination." };
  });
}
export async function handoffToDealAction(
  _state: NetworkActionState,
  fd: FormData,
): Promise<NetworkActionState> {
  return run(async (orgId) => {
    const row = await handoffToDeal(orgId, {
      opportunityId: value(fd, "id"),
      athleteId: value(fd, "athleteId"),
      permissionNote: value(fd, "permissionNote"),
      permissionConfirmed: value(fd, "permissionConfirmed") === "on",
    });
    return {
      success: "Draft deal ready for review.",
      dealUrl: "/dashboard/athletes/" + row.athleteId + "/deals/" + row.id,
    };
  });
}

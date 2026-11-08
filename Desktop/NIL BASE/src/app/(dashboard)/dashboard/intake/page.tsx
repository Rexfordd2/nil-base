import { parseCalendarDate } from "@/lib/calendar-date";
import { mimeTypeForFileName, putDocumentBytes } from "@/lib/storage/upload-attempt";
import { requireActiveOrganization } from "@/modules/orgs";
import {
  addAthleteAdvisor,
  addAthleteNote,
  addSchoolHistoryEntry,
  createAthlete,
  type EligibilityStatus,
  type TransferType,
} from "@/modules/athletes";
import {
  addDealParty,
  createDeal,
  transitionDealStatus,
  type DealCategory,
  type CompensationStructure,
} from "@/modules/deals";
import { abandonPendingUpload, confirmUpload, requestUploadUrl } from "@/modules/deal-documents";
import { canPerform } from "@/lib/permissions";
import { NbCard } from "@/components/design-system";
import { DealIntakeWizard } from "@/components/intake/deal-intake-wizard";

function parseDate(value: FormDataEntryValue | null): Date | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export default async function IntakePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedSearchParams = (await searchParams) ?? {};
  const orgCtx = await requireActiveOrganization();
  const narrativeParam = resolvedSearchParams.narrative;
  const narrativeMode =
    (Array.isArray(narrativeParam) ? narrativeParam[0] : narrativeParam) === "1";

  if (!canPerform(orgCtx.role, "deal:create") || !canPerform(orgCtx.role, "athlete:create")) {
    return (
      <NbCard className="p-6">
        <p className="text-sm text-slate-300">
          You do not have permission to run intake and start review cases.
        </p>
      </NbCard>
    );
  }

  async function startReviewAction(formData: FormData): Promise<{
    ok: boolean;
    redirectTo?: string;
    error?: string;
    warnings?: string[];
  }> {
    "use server";

    try {
      const athleteFirstName = ((formData.get("athleteFirstName") as string | null) ?? "").trim();
      const athleteLastName = ((formData.get("athleteLastName") as string | null) ?? "").trim();
      const athleteSport = ((formData.get("athleteSport") as string | null) ?? "").trim();
      const athletePosition = ((formData.get("athletePosition") as string | null) ?? "").trim();
      const athleteDobRaw = formData.get("athleteDob");
      const athleteDob =
        typeof athleteDobRaw === "string" && athleteDobRaw.trim()
          ? parseCalendarDate(athleteDobRaw)
          : undefined;
      const repName = ((formData.get("repName") as string | null) ?? "").trim();
      const repRole = ((formData.get("repRole") as string | null) ?? "").trim() || "Representative";
      const repEmail = ((formData.get("repEmail") as string | null) ?? "").trim();
      const repPhone = ((formData.get("repPhone") as string | null) ?? "").trim();

      const schoolName = ((formData.get("schoolName") as string | null) ?? "").trim();
      const transferStatus = ((formData.get("transferStatus") as string | null) ?? "").trim();
      const transferWindowContext =
        ((formData.get("transferWindowContext") as string | null) ?? "").trim();

      const counterpartyName =
        ((formData.get("counterpartyName") as string | null) ?? "").trim();
      const counterpartyType =
        ((formData.get("counterpartyType") as string | null) ?? "").trim();
      const associatedEntityName =
        ((formData.get("associatedEntityName") as string | null) ?? "").trim();
      const associatedEntityRelation =
        ((formData.get("associatedEntityRelation") as string | null) ?? "").trim();

      const dealTitle = ((formData.get("dealTitle") as string | null) ?? "").trim();
      const dealCategoryRaw = ((formData.get("dealCategory") as string | null) ?? "").trim();
      const compensationStructureRaw =
        ((formData.get("compensationStructure") as string | null) ?? "").trim();
      const compensationValueRaw =
        ((formData.get("compensationValue") as string | null) ?? "").trim();
      const businessPurpose = ((formData.get("businessPurpose") as string | null) ?? "").trim();

      const startDate = parseDate(formData.get("startDate"));
      const endDate = parseDate(formData.get("endDate"));
      const reviewDueDate = parseDate(formData.get("reviewDueDate"));
      const recruitingWindowContext =
        ((formData.get("recruitingWindowContext") as string | null) ?? "").trim();

      const requiredMissing = [
        !athleteFirstName ? "Athlete first name" : null,
        !athleteLastName ? "Athlete last name" : null,
        !athleteSport ? "Athlete sport" : null,
        !repName ? "Representative name" : null,
        !repEmail ? "Representative email" : null,
        !schoolName ? "School" : null,
        !counterpartyName ? "Counterparty name" : null,
        !dealTitle ? "Deal title" : null,
        !dealCategoryRaw ? "Deal category" : null,
        !businessPurpose ? "Business purpose" : null,
        !reviewDueDate ? "Review due date" : null,
      ].filter(Boolean);

      if (requiredMissing.length > 0) {
        return {
          ok: false,
          error: `Missing required fields: ${requiredMissing.join(", ")}`,
        };
      }

      const compensationValue = compensationValueRaw ? Number(compensationValueRaw) : undefined;
      if (compensationValueRaw && Number.isNaN(compensationValue)) {
        return {
          ok: false,
          error: "Compensation value must be a valid number.",
        };
      }
      const dueDate = reviewDueDate as Date;

      const athleteCreateInput: Parameters<typeof createAthlete>[0] = {
        orgId: orgCtx.orgId,
        firstName: athleteFirstName,
        lastName: athleteLastName,
        sport: athleteSport,
        eligibilityStatus: "ACTIVE" as EligibilityStatus,
      };
      if (athletePosition) athleteCreateInput.position = athletePosition;
      if (athleteDob) athleteCreateInput.dateOfBirth = athleteDob;
      const athlete = await createAthlete(athleteCreateInput);

      const advisorInput: Parameters<typeof addAthleteAdvisor>[0] = {
        orgId: orgCtx.orgId,
        athleteId: athlete.id,
        name: repName,
        relationship: repRole,
        contactEmail: repEmail,
      };
      if (repPhone) advisorInput.contactPhone = repPhone;
      await addAthleteAdvisor(advisorInput);

      const schoolHistoryInput: Parameters<typeof addSchoolHistoryEntry>[0] = {
        orgId: orgCtx.orgId,
        athleteId: athlete.id,
        institution: schoolName,
        startDate: startDate ?? new Date(),
      };
      if (transferStatus.toLowerCase().includes("portal")) {
        schoolHistoryInput.transferType = "PORTAL" as TransferType;
      } else if (transferStatus.toLowerCase().includes("graduate")) {
        schoolHistoryInput.transferType = "GRADUATE" as TransferType;
      }
      if (transferWindowContext) schoolHistoryInput.notes = transferWindowContext;
      await addSchoolHistoryEntry(schoolHistoryInput);

      const dealCreateInput: Parameters<typeof createDeal>[0] = {
        orgId: orgCtx.orgId,
        athleteId: athlete.id,
        title: dealTitle,
        category: dealCategoryRaw as DealCategory,
        counterpartyName,
        sourceTag: "INTAKE_FORM",
        dueDate,
      };
      if (counterpartyType) dealCreateInput.counterpartyType = counterpartyType;
      if (compensationStructureRaw) {
        dealCreateInput.compensationStructure = compensationStructureRaw as CompensationStructure;
      }
      if (compensationValue !== undefined) dealCreateInput.compensationValue = compensationValue;
      if (startDate) dealCreateInput.startDate = startDate;
      if (endDate) dealCreateInput.endDate = endDate;
      const deal = await createDeal(dealCreateInput);

      const repPartyInput: Parameters<typeof addDealParty>[0] = {
        orgId: orgCtx.orgId,
        dealId: deal.id,
        name: repName,
        role: repRole,
      };
      if (repEmail) repPartyInput.email = repEmail;
      if (repPhone) repPartyInput.phone = repPhone;
      await addDealParty(repPartyInput);

      if (associatedEntityName) {
        const associatedEntityParty: Parameters<typeof addDealParty>[0] = {
          orgId: orgCtx.orgId,
          dealId: deal.id,
          name: associatedEntityName,
          role: associatedEntityRelation || "Associated Entity",
        };
        await addDealParty(associatedEntityParty);
      }

      const warnings: string[] = [];
      const files = formData.getAll("documents").filter((entry): entry is File => entry instanceof File);
      const documentTagsJson = (formData.get("documentTagsJson") as string | null) ?? "[]";

      let tagManifest = "";
      try {
        const tags = JSON.parse(documentTagsJson) as Array<{
          filename: string;
          documentType: string;
        }>;
        if (tags.length > 0) {
          tagManifest = tags.map((item) => `${item.filename}: ${item.documentType}`).join("; ");
        }
      } catch {
        warnings.push("Document tags could not be parsed. Continuing with upload flow.");
      }

      for (const file of files) {
        const mimeType = mimeTypeForFileName(file.name, file.type);
        let pendingDocumentId: string | null = null;
        try {
          const upload = await requestUploadUrl({
            orgId: orgCtx.orgId,
            filename: file.name,
            mimeType,
            sizeBytes: file.size,
            uploadedByUserId: "",
            athleteId: athlete.id,
            dealId: deal.id,
          });
          pendingDocumentId = upload.documentId;

          const uploadResp = await putDocumentBytes(
            upload.uploadUrl,
            mimeType,
            Buffer.from(await file.arrayBuffer()),
          );
          if (!uploadResp.ok) {
            await abandonPendingUpload(upload.documentId, orgCtx.orgId);
            pendingDocumentId = null;
            warnings.push(`Upload failed for ${file.name} (HTTP ${uploadResp.status}).`);
            continue;
          }

          await confirmUpload(upload.documentId, orgCtx.orgId);
        } catch {
          if (pendingDocumentId) {
            await abandonPendingUpload(pendingDocumentId, orgCtx.orgId).catch(() => undefined);
          }
          warnings.push(`The file was not stored. The deal record was not changed. (${file.name})`);
        }
      }

      const intakeContextNote = [
        `Intake context: business purpose "${businessPurpose}".`,
        transferWindowContext ? `Transfer context: ${transferWindowContext}.` : null,
        recruitingWindowContext ? `Recruiting context: ${recruitingWindowContext}.` : null,
        tagManifest ? `Document tags: ${tagManifest}.` : null,
      ]
        .filter(Boolean)
        .join(" ");

      await addAthleteNote({
        orgId: orgCtx.orgId,
        athleteId: athlete.id,
        body: intakeContextNote,
      });

      await transitionDealStatus(
        orgCtx.orgId,
        deal.id,
        "REVIEW",
        "Case started from multi-step intake workflow.",
      );

      return {
        ok: true,
        redirectTo: `/dashboard/athletes/${athlete.id}/deals/${deal.id}`,
        warnings,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to start review for this intake.",
      };
    }
  }

  return (
    <div className="space-y-5">
      <NbCard className="p-6">
        <p className="nb-kicker">Operator Intake Desk</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-100">
          Structured intake and review start
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">
          Capture intake facts in a review-ready format with evidence tagging, transfer context,
          and counterparty structure. Save drafts as you collect facts, then start review when ready.
        </p>
        {narrativeMode ? (
          <p className="mt-3 rounded-md border border-sky-900/60 bg-sky-950/20 px-3 py-2 text-sm text-sky-200">
            Demo narrative mode is on. Use &quot;Load demo case&quot; to prefill the strongest operator
            scenario.
          </p>
        ) : null}
      </NbCard>

      <DealIntakeWizard
        orgName={orgCtx.orgName}
        onStartReview={startReviewAction}
        narrativeMode={narrativeMode}
      />
    </div>
  );
}

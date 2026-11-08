/**
 * athletes — public service functions.
 *
 * All functions:
 * - Call requireOrgAccess before any data access.
 * - Enforce named permissions (athlete:create / athlete:read / athlete:update).
 * - Include organizationId in every query via the query layer.
 * - Emit an audit event after every state-changing operation.
 */
import { requireOrgAccess } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { createAuditEvent } from "@/modules/audit/service";
import { getMembershipForOrg, resolveUserByEmail } from "@/modules/users-and-membership";
import {
  findAthletesByOrg,
  findAthleteById as queryAthleteById,
  insertAthlete,
  setAthletePortalUser,
  updateAthleteRecord,
  insertSchoolHistory,
  updateSchoolHistoryRecord,
  insertAthleteAdvisor,
  insertAthleteGuardian,
  insertAthleteNote,
  findAthleteDocuments,
} from "./queries";
import {
  createAthleteSchema,
  updateAthleteSchema,
  addSchoolHistorySchema,
  updateSchoolHistorySchema,
  addAthleteAdvisorSchema,
  addAthleteGuardianSchema,
  addAthleteNoteSchema,
} from "./validators";
import type {
  CreateAthleteInput,
  UpdateAthleteInput,
  AddSchoolHistoryInput,
  UpdateSchoolHistoryInput,
  AddAthleteAdvisorInput,
  AddAthleteGuardianInput,
  AddAthleteNoteInput,
  AthleteSummary,
  AthleteDetail,
  SchoolHistoryRecord,
  AdvisorRecord,
  GuardianRecord,
  AthleteNoteRecord,
  LinkedDocumentRecord,
  EligibilityStatus,
  TransferType,
} from "./types";

// ─── Athlete CRUD ──────────────────────────────────────────────────────────────

export async function createAthlete(
  input: CreateAthleteInput,
): Promise<AthleteSummary> {
  const ctx = await requireOrgAccess(input.orgId, "athlete:create");

  const parsed = createAthleteSchema.safeParse({
    firstName: input.firstName,
    lastName: input.lastName,
    sport: input.sport,
    position: input.position,
    dateOfBirth: input.dateOfBirth,
    eligibilityStatus: input.eligibilityStatus,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid athlete data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const insertData: Parameters<typeof insertAthlete>[0] = {
    organizationId: input.orgId,
    firstName: parsed.data.firstName,
    lastName: parsed.data.lastName,
    sport: parsed.data.sport,
    eligibilityStatus: parsed.data.eligibilityStatus,
    createdById: ctx.user.userId,
  };
  if (parsed.data.position !== undefined) insertData.position = parsed.data.position;
  if (parsed.data.dateOfBirth instanceof Date) insertData.dateOfBirth = parsed.data.dateOfBirth;
  const athlete = await insertAthlete(insertData);

  await createAuditEvent({
    orgId: input.orgId,
    action: "athlete.created",
    entityType: "Athlete",
    entityId: athlete.id,
    actorUserId: ctx.user.userId,
    after: {
      firstName: athlete.firstName,
      lastName: athlete.lastName,
      sport: athlete.sport,
      eligibilityStatus: athlete.eligibilityStatus,
    },
  });

  return {
    id: athlete.id,
    orgId: athlete.organizationId,
    firstName: athlete.firstName,
    lastName: athlete.lastName,
    sport: athlete.sport,
    position: athlete.position,
    eligibilityStatus: athlete.eligibilityStatus as EligibilityStatus,
    createdAt: athlete.createdAt,
  };
}

export async function updateAthlete(
  orgId: string,
  athleteId: string,
  input: UpdateAthleteInput,
): Promise<AthleteSummary> {
  const ctx = await requireOrgAccess(orgId, "athlete:update");

  const parsed = updateAthleteSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid update data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  // Verify athlete exists and belongs to the org before updating.
  const existing = await queryAthleteById(athleteId, orgId);
  if (!existing) {
    throw new NotFoundError("Athlete", athleteId);
  }

  const updateData: Parameters<typeof updateAthleteRecord>[2] = {};
  if (parsed.data.firstName !== undefined) updateData.firstName = parsed.data.firstName;
  if (parsed.data.lastName !== undefined) updateData.lastName = parsed.data.lastName;
  if (parsed.data.sport !== undefined) updateData.sport = parsed.data.sport;
  if (parsed.data.position !== undefined) updateData.position = parsed.data.position;
  if (parsed.data.dateOfBirth !== undefined) updateData.dateOfBirth = parsed.data.dateOfBirth;
  if (parsed.data.eligibilityStatus !== undefined)
    updateData.eligibilityStatus = parsed.data.eligibilityStatus;
  const updated = await updateAthleteRecord(athleteId, orgId, updateData);

  if (!updated) {
    throw new NotFoundError("Athlete", athleteId);
  }

  await createAuditEvent({
    orgId,
    action: "athlete.updated",
    entityType: "Athlete",
    entityId: athleteId,
    actorUserId: ctx.user.userId,
    before: {
      firstName: existing.firstName,
      lastName: existing.lastName,
      sport: existing.sport,
      eligibilityStatus: existing.eligibilityStatus,
    },
    after: {
      firstName: updated.firstName,
      lastName: updated.lastName,
      sport: updated.sport,
      eligibilityStatus: updated.eligibilityStatus,
    },
  });

  return {
    id: updated.id,
    orgId: updated.organizationId,
    firstName: updated.firstName,
    lastName: updated.lastName,
    sport: updated.sport,
    position: updated.position,
    eligibilityStatus: updated.eligibilityStatus as EligibilityStatus,
    createdAt: updated.createdAt,
  };
}

export async function getAthleteById(
  orgId: string,
  athleteId: string,
): Promise<AthleteDetail | null> {
  await requireOrgAccess(orgId, "athlete:read");

  const row = await queryAthleteById(athleteId, orgId);
  if (!row) return null;

  return {
    id: row.id,
    orgId: row.organizationId,
    firstName: row.firstName,
    lastName: row.lastName,
    dateOfBirth: row.dateOfBirth,
    sport: row.sport,
    position: row.position,
    eligibilityStatus: row.eligibilityStatus as EligibilityStatus,
    createdById: row.createdById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    schoolHistories: row.schoolHistories.map(
      (s): SchoolHistoryRecord => ({
        id: s.id,
        institution: s.institution,
        startDate: s.startDate,
        endDate: s.endDate,
        transferType: s.transferType as TransferType | null,
        notes: s.notes,
        createdAt: s.createdAt,
      }),
    ),
    advisors: row.advisors.map(
      (a): AdvisorRecord => ({
        id: a.id,
        userId: a.userId,
        name: a.name,
        relationship: a.relationship,
        contactEmail: a.contactEmail,
        contactPhone: a.contactPhone,
        createdAt: a.createdAt,
      }),
    ),
    guardians: row.guardians.map(
      (g): GuardianRecord => ({
        id: g.id,
        userId: g.userId,
        name: g.name,
        relationship: g.relationship,
        contactEmail: g.contactEmail,
        contactPhone: g.contactPhone,
        createdAt: g.createdAt,
      }),
    ),
    notes: row.notes.map(
      (n): AthleteNoteRecord => ({
        id: n.id,
        body: n.body,
        authorId: n.authorId,
        authorName: n.author.name,
        createdAt: n.createdAt,
      }),
    ),
    documents: row.documents.map(
      (d): LinkedDocumentRecord => ({
        id: d.id,
        filename: d.filename,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        extractionStatus: d.extractionStatus,
        uploadedById: d.uploadedById,
        createdAt: d.createdAt,
      }),
    ),
  };
}

export async function listAthletesForOrganization(
  orgId: string,
): Promise<AthleteSummary[]> {
  await requireOrgAccess(orgId, "athlete:read");

  const rows = await findAthletesByOrg(orgId);
  return rows.map(
    (row): AthleteSummary => ({
      id: row.id,
      orgId: row.organizationId,
      firstName: row.firstName,
      lastName: row.lastName,
      sport: row.sport,
      position: row.position,
      eligibilityStatus: row.eligibilityStatus as EligibilityStatus,
      createdAt: row.createdAt,
    }),
  );
}

// ─── School history ────────────────────────────────────────────────────────────

export async function addSchoolHistoryEntry(
  input: AddSchoolHistoryInput,
): Promise<SchoolHistoryRecord> {
  const ctx = await requireOrgAccess(input.orgId, "athlete:update");

  const parsed = addSchoolHistorySchema.safeParse({
    institution: input.institution,
    startDate: input.startDate,
    endDate: input.endDate,
    transferType: input.transferType,
    notes: input.notes,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid school history data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  // Verify athlete exists and belongs to this org.
  const athlete = await queryAthleteById(input.athleteId, input.orgId);
  if (!athlete) {
    throw new NotFoundError("Athlete", input.athleteId);
  }

  const schData: Parameters<typeof insertSchoolHistory>[0] = {
    organizationId: input.orgId,
    athleteId: input.athleteId,
    institution: parsed.data.institution,
    startDate: parsed.data.startDate,
  };
  if (parsed.data.endDate !== undefined) schData.endDate = parsed.data.endDate;
  if (parsed.data.transferType !== undefined) schData.transferType = parsed.data.transferType;
  if (parsed.data.notes !== undefined) schData.notes = parsed.data.notes;
  const record = await insertSchoolHistory(schData);

  await createAuditEvent({
    orgId: input.orgId,
    action: "athlete.school-history.added",
    entityType: "SchoolHistory",
    entityId: record.id,
    actorUserId: ctx.user.userId,
    after: {
      athleteId: input.athleteId,
      institution: record.institution,
      startDate: record.startDate.toISOString(),
    },
  });

  return {
    id: record.id,
    institution: record.institution,
    startDate: record.startDate,
    endDate: record.endDate,
    transferType: record.transferType as TransferType | null,
    notes: record.notes,
    createdAt: record.createdAt,
  };
}

export async function updateSchoolHistoryEntry(
  orgId: string,
  athleteId: string,
  schoolHistoryId: string,
  input: UpdateSchoolHistoryInput,
): Promise<SchoolHistoryRecord> {
  const ctx = await requireOrgAccess(orgId, "athlete:update");

  const parsed = updateSchoolHistorySchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid school history update",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const shUpdateData: Parameters<typeof updateSchoolHistoryRecord>[3] = {};
  if (parsed.data.institution !== undefined)
    shUpdateData.institution = parsed.data.institution;
  if (parsed.data.startDate !== undefined)
    shUpdateData.startDate = parsed.data.startDate;
  if (parsed.data.endDate !== undefined) shUpdateData.endDate = parsed.data.endDate;
  if (parsed.data.transferType !== undefined)
    shUpdateData.transferType = parsed.data.transferType;
  if (parsed.data.notes !== undefined) shUpdateData.notes = parsed.data.notes;
  const updated = await updateSchoolHistoryRecord(
    schoolHistoryId,
    athleteId,
    orgId,
    shUpdateData,
  );

  if (!updated) {
    throw new NotFoundError("SchoolHistory", schoolHistoryId);
  }

  await createAuditEvent({
    orgId,
    action: "athlete.school-history.updated",
    entityType: "SchoolHistory",
    entityId: schoolHistoryId,
    actorUserId: ctx.user.userId,
    after: { institution: updated.institution },
  });

  return {
    id: updated.id,
    institution: updated.institution,
    startDate: updated.startDate,
    endDate: updated.endDate,
    transferType: updated.transferType as TransferType | null,
    notes: updated.notes,
    createdAt: updated.createdAt,
  };
}

// ─── Advisor ──────────────────────────────────────────────────────────────────

export async function addAthleteAdvisor(
  input: AddAthleteAdvisorInput,
): Promise<AdvisorRecord> {
  const ctx = await requireOrgAccess(input.orgId, "athlete:update");

  const parsed = addAthleteAdvisorSchema.safeParse({
    name: input.name,
    relationship: input.relationship,
    contactEmail: input.contactEmail,
    contactPhone: input.contactPhone,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid advisor data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const athlete = await queryAthleteById(input.athleteId, input.orgId);
  if (!athlete) {
    throw new NotFoundError("Athlete", input.athleteId);
  }

  const advData: Parameters<typeof insertAthleteAdvisor>[0] = {
    organizationId: input.orgId,
    athleteId: input.athleteId,
    name: parsed.data.name,
    relationship: parsed.data.relationship,
  };
  if (input.userId !== undefined) advData.userId = input.userId;
  if (parsed.data.contactEmail !== undefined)
    advData.contactEmail = parsed.data.contactEmail;
  if (parsed.data.contactPhone !== undefined)
    advData.contactPhone = parsed.data.contactPhone;
  const record = await insertAthleteAdvisor(advData);

  await createAuditEvent({
    orgId: input.orgId,
    action: "athlete.advisor.added",
    entityType: "AthleteAdvisor",
    entityId: record.id,
    actorUserId: ctx.user.userId,
    after: {
      athleteId: input.athleteId,
      name: record.name,
      relationship: record.relationship,
    },
  });

  return {
    id: record.id,
    userId: record.userId,
    name: record.name,
    relationship: record.relationship,
    contactEmail: record.contactEmail,
    contactPhone: record.contactPhone,
    createdAt: record.createdAt,
  };
}

export async function linkAthletePortalLogin(
  orgId: string,
  athleteId: string,
  email: string,
) {
  const ctx = await requireOrgAccess(orgId, "athlete:update");
  const athlete = await queryAthleteById(athleteId, orgId);
  if (!athlete) throw new NotFoundError("Athlete", athleteId);
  const account = await resolveUserByEmail(email);
  if (!account) {
    throw new ValidationError("That email does not have an account yet.");
  }
  const membership = await getMembershipForOrg(orgId, account.id);
  if (!membership || membership.role !== "ATHLETE") {
    throw new ValidationError(
      "Invite that person into this organization as an athlete before linking the portal.",
    );
  }
  try {
    const updated = await setAthletePortalUser(orgId, athleteId, account.id);
    if (updated.count !== 1) throw new NotFoundError("Athlete", athleteId);
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new ValidationError("That login is already linked to an athlete record.");
    }
    throw error;
  }
  await createAuditEvent({
    orgId,
    action: "athlete.portal.linked",
    entityType: "Athlete",
    entityId: athleteId,
    actorUserId: ctx.user.userId,
    after: { portalUserId: account.id },
  });
}

// ─── Guardian ─────────────────────────────────────────────────────────────────

export async function addAthleteGuardian(
  input: AddAthleteGuardianInput,
): Promise<GuardianRecord> {
  const ctx = await requireOrgAccess(input.orgId, "athlete:update");

  const parsed = addAthleteGuardianSchema.safeParse({
    name: input.name,
    relationship: input.relationship,
    contactEmail: input.contactEmail,
    contactPhone: input.contactPhone,
  });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid guardian data",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const athlete = await queryAthleteById(input.athleteId, input.orgId);
  if (!athlete) {
    throw new NotFoundError("Athlete", input.athleteId);
  }

  const grdData: Parameters<typeof insertAthleteGuardian>[0] = {
    organizationId: input.orgId,
    athleteId: input.athleteId,
    name: parsed.data.name,
    relationship: parsed.data.relationship,
  };
  if (input.userId !== undefined) grdData.userId = input.userId;
  if (parsed.data.contactEmail !== undefined) {
    grdData.contactEmail = parsed.data.contactEmail;
    const linkedUser = await resolveUserByEmail(parsed.data.contactEmail);
    if (linkedUser) grdData.userId = linkedUser.id;
  }
  if (parsed.data.contactPhone !== undefined)
    grdData.contactPhone = parsed.data.contactPhone;
  const record = await insertAthleteGuardian(grdData);

  await createAuditEvent({
    orgId: input.orgId,
    action: "athlete.guardian.added",
    entityType: "AthleteGuardian",
    entityId: record.id,
    actorUserId: ctx.user.userId,
    after: {
      athleteId: input.athleteId,
      name: record.name,
      relationship: record.relationship,
    },
  });

  return {
    id: record.id,
    userId: record.userId,
    name: record.name,
    relationship: record.relationship,
    contactEmail: record.contactEmail,
    contactPhone: record.contactPhone,
    createdAt: record.createdAt,
  };
}

// ─── Notes ────────────────────────────────────────────────────────────────────

export async function addAthleteNote(
  input: AddAthleteNoteInput,
): Promise<AthleteNoteRecord> {
  const ctx = await requireOrgAccess(input.orgId, "athlete:update");

  const parsed = addAthleteNoteSchema.safeParse({ body: input.body });
  if (!parsed.success) {
    throw new ValidationError(
      "Invalid note",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const athlete = await queryAthleteById(input.athleteId, input.orgId);
  if (!athlete) {
    throw new NotFoundError("Athlete", input.athleteId);
  }

  const record = await insertAthleteNote({
    organizationId: input.orgId,
    athleteId: input.athleteId,
    authorId: ctx.user.userId,
    body: parsed.data.body,
  });

  await createAuditEvent({
    orgId: input.orgId,
    action: "athlete.note.added",
    entityType: "AthleteNote",
    entityId: record.id,
    actorUserId: ctx.user.userId,
    after: { athleteId: input.athleteId },
  });

  return {
    id: record.id,
    body: record.body,
    authorId: record.authorId,
    authorName: ctx.user.name,
    createdAt: record.createdAt,
  };
}

// ─── Documents ────────────────────────────────────────────────────────────────

export async function listAthleteDocuments(
  orgId: string,
  athleteId: string,
): Promise<LinkedDocumentRecord[]> {
  await requireOrgAccess(orgId, "athlete:read");

  const docs = await findAthleteDocuments(athleteId, orgId);
  return docs.map(
    (d): LinkedDocumentRecord => ({
      id: d.id,
      filename: d.filename,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      extractionStatus: d.extractionStatus,
      uploadedById: d.uploadedById,
      createdAt: d.createdAt,
    }),
  );
}

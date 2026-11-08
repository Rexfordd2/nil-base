/**
 * athletes — Prisma query layer.
 * PRIVATE — do not import from outside this module.
 *
 * Every query against an org-owned table MUST include organizationId in the
 * WHERE clause. Never expose storageKey or other internal blob fields.
 */
import { db } from "@/lib/database";
import type {
  AthleteEligibilityStatus,
  SchoolTransferType,
} from "@prisma/client";

// ─── Athlete ──────────────────────────────────────────────────────────────────

export async function findAthletesByOrg(organizationId: string) {
  return db.athlete.findMany({
    where: { organizationId },
    select: {
      id: true,
      organizationId: true,
      firstName: true,
      lastName: true,
      sport: true,
      position: true,
      eligibilityStatus: true,
      createdAt: true,
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
}

export async function findAthleteById(id: string, organizationId: string) {
  return db.athlete.findFirst({
    where: { id, organizationId },
    select: {
      id: true,
      organizationId: true,
      firstName: true,
      lastName: true,
      dateOfBirth: true,
      sport: true,
      position: true,
      eligibilityStatus: true,
      createdById: true,
      createdAt: true,
      updatedAt: true,
      schoolHistories: {
        select: {
          id: true,
          institution: true,
          startDate: true,
          endDate: true,
          transferType: true,
          notes: true,
          createdAt: true,
        },
        orderBy: { startDate: "desc" },
      },
      advisors: {
        select: {
          id: true,
          userId: true,
          name: true,
          relationship: true,
          contactEmail: true,
          contactPhone: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      guardians: {
        select: {
          id: true,
          userId: true,
          name: true,
          relationship: true,
          contactEmail: true,
          contactPhone: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      notes: {
        select: {
          id: true,
          body: true,
          authorId: true,
          createdAt: true,
          author: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      documents: {
        select: {
          id: true,
          filename: true,
          mimeType: true,
          sizeBytes: true,
          extractionStatus: true,
          uploadedById: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

export async function setAthletePortalUser(
  organizationId: string,
  athleteId: string,
  portalUserId: string,
) {
  return db.athlete.updateMany({
    where: { id: athleteId, organizationId },
    data: { portalUserId },
  });
}

export async function insertAthlete(data: {
  organizationId: string;
  firstName: string;
  lastName: string;
  sport: string;
  position?: string;
  dateOfBirth?: Date;
  eligibilityStatus: string;
  createdById: string;
}) {
  return db.athlete.create({
    data: {
      organizationId: data.organizationId,
      firstName: data.firstName,
      lastName: data.lastName,
      sport: data.sport,
      ...(data.position !== undefined ? { position: data.position } : {}),
      ...(data.dateOfBirth !== undefined
        ? { dateOfBirth: data.dateOfBirth }
        : {}),
      eligibilityStatus: data.eligibilityStatus as AthleteEligibilityStatus,
      createdById: data.createdById,
    },
    select: {
      id: true,
      organizationId: true,
      firstName: true,
      lastName: true,
      sport: true,
      position: true,
      eligibilityStatus: true,
      createdAt: true,
    },
  });
}

export async function updateAthleteRecord(
  id: string,
  organizationId: string,
  data: {
    firstName?: string;
    lastName?: string;
    sport?: string;
    position?: string | null;
    dateOfBirth?: Date | null;
    eligibilityStatus?: string;
  },
) {
  const result = await db.athlete.updateMany({
    where: { id, organizationId },
    data: {
      ...(data.firstName !== undefined ? { firstName: data.firstName } : {}),
      ...(data.lastName !== undefined ? { lastName: data.lastName } : {}),
      ...(data.sport !== undefined ? { sport: data.sport } : {}),
      ...(data.position !== undefined ? { position: data.position } : {}),
      ...(data.dateOfBirth !== undefined
        ? { dateOfBirth: data.dateOfBirth }
        : {}),
      ...(data.eligibilityStatus !== undefined
        ? {
            eligibilityStatus:
              data.eligibilityStatus as AthleteEligibilityStatus,
          }
        : {}),
    },
  });
  if (result.count === 0) return null;
  return db.athlete.findFirst({
    where: { id, organizationId },
    select: {
      id: true,
      organizationId: true,
      firstName: true,
      lastName: true,
      sport: true,
      position: true,
      eligibilityStatus: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

// ─── SchoolHistory ────────────────────────────────────────────────────────────

export async function insertSchoolHistory(data: {
  organizationId: string;
  athleteId: string;
  institution: string;
  startDate: Date;
  endDate?: Date;
  transferType?: string;
  notes?: string;
}) {
  return db.schoolHistory.create({
    data: {
      organizationId: data.organizationId,
      athleteId: data.athleteId,
      institution: data.institution,
      startDate: data.startDate,
      ...(data.endDate !== undefined ? { endDate: data.endDate } : {}),
      ...(data.transferType !== undefined
        ? { transferType: data.transferType as SchoolTransferType }
        : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
    },
    select: {
      id: true,
      institution: true,
      startDate: true,
      endDate: true,
      transferType: true,
      notes: true,
      createdAt: true,
    },
  });
}

export async function updateSchoolHistoryRecord(
  id: string,
  athleteId: string,
  organizationId: string,
  data: {
    institution?: string;
    startDate?: Date;
    endDate?: Date | null;
    transferType?: string | null;
    notes?: string | null;
  },
) {
  const result = await db.schoolHistory.updateMany({
    where: { id, athleteId, organizationId },
    data: {
      ...(data.institution !== undefined
        ? { institution: data.institution }
        : {}),
      ...(data.startDate !== undefined ? { startDate: data.startDate } : {}),
      ...(data.endDate !== undefined ? { endDate: data.endDate } : {}),
      ...(data.transferType !== undefined
        ? {
            transferType:
              data.transferType !== null
                ? (data.transferType as SchoolTransferType)
                : null,
          }
        : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
    },
  });
  if (result.count === 0) return null;
  return db.schoolHistory.findFirst({
    where: { id, athleteId, organizationId },
    select: {
      id: true,
      institution: true,
      startDate: true,
      endDate: true,
      transferType: true,
      notes: true,
      createdAt: true,
    },
  });
}

// ─── AthleteAdvisor ───────────────────────────────────────────────────────────

export async function insertAthleteAdvisor(data: {
  organizationId: string;
  athleteId: string;
  userId?: string;
  name: string;
  relationship: string;
  contactEmail?: string;
  contactPhone?: string;
}) {
  return db.athleteAdvisor.create({
    data: {
      organizationId: data.organizationId,
      athleteId: data.athleteId,
      ...(data.userId !== undefined ? { userId: data.userId } : {}),
      name: data.name,
      relationship: data.relationship,
      ...(data.contactEmail !== undefined
        ? { contactEmail: data.contactEmail }
        : {}),
      ...(data.contactPhone !== undefined
        ? { contactPhone: data.contactPhone }
        : {}),
    },
    select: {
      id: true,
      userId: true,
      name: true,
      relationship: true,
      contactEmail: true,
      contactPhone: true,
      createdAt: true,
    },
  });
}

// ─── AthleteGuardian ──────────────────────────────────────────────────────────

export async function insertAthleteGuardian(data: {
  organizationId: string;
  athleteId: string;
  userId?: string;
  name: string;
  relationship: string;
  contactEmail?: string;
  contactPhone?: string;
}) {
  return db.athleteGuardian.create({
    data: {
      organizationId: data.organizationId,
      athleteId: data.athleteId,
      ...(data.userId !== undefined ? { userId: data.userId } : {}),
      name: data.name,
      relationship: data.relationship,
      ...(data.contactEmail !== undefined
        ? { contactEmail: data.contactEmail }
        : {}),
      ...(data.contactPhone !== undefined
        ? { contactPhone: data.contactPhone }
        : {}),
    },
    select: {
      id: true,
      userId: true,
      name: true,
      relationship: true,
      contactEmail: true,
      contactPhone: true,
      createdAt: true,
    },
  });
}

// ─── AthleteNote ──────────────────────────────────────────────────────────────

export async function insertAthleteNote(data: {
  organizationId: string;
  athleteId: string;
  authorId: string;
  body: string;
}) {
  return db.athleteNote.create({
    data: {
      organizationId: data.organizationId,
      athleteId: data.athleteId,
      authorId: data.authorId,
      body: data.body,
    },
    select: {
      id: true,
      body: true,
      authorId: true,
      createdAt: true,
    },
  });
}

// ─── Documents (read-only listing) ───────────────────────────────────────────

export async function findAthleteDocuments(
  athleteId: string,
  organizationId: string,
) {
  return db.document.findMany({
    where: { athleteId, organizationId },
    select: {
      id: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      extractionStatus: true,
      uploadedById: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

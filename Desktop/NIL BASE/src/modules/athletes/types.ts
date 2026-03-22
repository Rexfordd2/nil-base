/**
 * athletes — domain types.
 * PRIVATE — other modules import from index.ts only.
 */

export type EligibilityStatus = "ACTIVE" | "TRANSFERRED" | "GRADUATED" | "EXHAUSTED";
export type TransferType = "PORTAL" | "GRADUATE" | "MEDICAL";

// ─── Input shapes ──────────────────────────────────────────────────────────────

export interface CreateAthleteInput {
  orgId: string;
  firstName: string;
  lastName: string;
  sport: string;
  position?: string;
  dateOfBirth?: Date;
  eligibilityStatus: EligibilityStatus;
}

export interface UpdateAthleteInput {
  firstName?: string;
  lastName?: string;
  sport?: string;
  position?: string | null;
  dateOfBirth?: Date | null;
  eligibilityStatus?: EligibilityStatus;
}

export interface AddSchoolHistoryInput {
  orgId: string;
  athleteId: string;
  institution: string;
  startDate: Date;
  endDate?: Date;
  transferType?: TransferType;
  notes?: string;
}

export interface UpdateSchoolHistoryInput {
  institution?: string;
  startDate?: Date;
  endDate?: Date | null;
  transferType?: TransferType | null;
  notes?: string | null;
}

export interface AddAthleteAdvisorInput {
  orgId: string;
  athleteId: string;
  userId?: string;
  name: string;
  relationship: string;
  contactEmail?: string;
  contactPhone?: string;
}

export interface AddAthleteGuardianInput {
  orgId: string;
  athleteId: string;
  userId?: string;
  name: string;
  relationship: string;
  contactEmail?: string;
  contactPhone?: string;
}

export interface AddAthleteNoteInput {
  orgId: string;
  athleteId: string;
  body: string;
}

// ─── Output shapes ─────────────────────────────────────────────────────────────

export interface AthleteSummary {
  id: string;
  orgId: string;
  firstName: string;
  lastName: string;
  sport: string;
  position: string | null;
  eligibilityStatus: EligibilityStatus;
  createdAt: Date;
}

export interface SchoolHistoryRecord {
  id: string;
  institution: string;
  startDate: Date;
  endDate: Date | null;
  transferType: TransferType | null;
  notes: string | null;
  createdAt: Date;
}

export interface AdvisorRecord {
  id: string;
  userId: string | null;
  name: string;
  relationship: string;
  contactEmail: string | null;
  contactPhone: string | null;
  createdAt: Date;
}

export interface GuardianRecord {
  id: string;
  userId: string | null;
  name: string;
  relationship: string;
  contactEmail: string | null;
  contactPhone: string | null;
  createdAt: Date;
}

export interface AthleteNoteRecord {
  id: string;
  body: string;
  authorId: string;
  authorName: string;
  createdAt: Date;
}

export interface LinkedDocumentRecord {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  extractionStatus: string;
  uploadedById: string;
  createdAt: Date;
}

export interface AthleteDetail extends AthleteSummary {
  dateOfBirth: Date | null;
  createdById: string;
  updatedAt: Date;
  schoolHistories: SchoolHistoryRecord[];
  advisors: AdvisorRecord[];
  guardians: GuardianRecord[];
  notes: AthleteNoteRecord[];
  documents: LinkedDocumentRecord[];
}

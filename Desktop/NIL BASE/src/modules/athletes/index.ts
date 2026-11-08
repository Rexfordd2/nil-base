/**
 * athletes — public module entrypoint.
 * Other modules import ONLY from this file.
 */
export {
  createAthlete,
  updateAthlete,
  getAthleteById,
  listAthletesForOrganization,
  addSchoolHistoryEntry,
  updateSchoolHistoryEntry,
  addAthleteAdvisor,
  addAthleteGuardian,
  linkAthletePortalLogin,
  addAthleteNote,
  listAthleteDocuments,
} from "./service";

export type {
  AthleteSummary,
  AthleteDetail,
  SchoolHistoryRecord,
  AdvisorRecord,
  GuardianRecord,
  AthleteNoteRecord,
  LinkedDocumentRecord,
  CreateAthleteInput,
  UpdateAthleteInput,
  AddSchoolHistoryInput,
  UpdateSchoolHistoryInput,
  AddAthleteAdvisorInput,
  AddAthleteGuardianInput,
  AddAthleteNoteInput,
  EligibilityStatus,
  TransferType,
} from "./types";

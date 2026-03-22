/**
 * deals — public module entrypoint.
 * Other modules import ONLY from this file.
 */
export {
  createDeal,
  updateDeal,
  getDealById,
  listDealsForAthlete,
  addDealParty,
  addDeliverable,
  updateDeliverable,
  runCompletenessCheck,
  transitionDealStatus,
  listDealRevisionHistory,
  createRevisionSnapshot,
} from "./service";
export type {
  DealSummary,
  DealDetail,
  DealPartyRecord,
  DeliverableRecord,
  RevisionRecord,
  CompletenessResult,
  CreateDealInput,
  UpdateDealInput,
  AddDealPartyInput,
  AddDeliverableInput,
  UpdateDeliverableInput,
  DealStatus,
  DealCategory,
  DealSourceTag,
  CompensationStructure,
} from "./types";

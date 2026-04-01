/**
 * timeline — public module entrypoint.
 * Other modules import ONLY from this file.
 */
export {
  createTimelineEvent,
  listTimelineEventsForAthlete,
  listTimelineEventsForDeal,
  /** @deprecated Use createTimelineEvent */
  addTimelineEvent,
  /** @deprecated Use listTimelineEventsForAthlete */
  listAthleteTimeline,
  /** @deprecated Use listTimelineEventsForDeal */
  listDealTimeline,
} from "./service";
export type {
  TimelineEventRecord,
  CreateTimelineEventInput,
  TimelineEventType,
} from "./types";

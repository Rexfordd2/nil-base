/**
 * analytics — public module entrypoint.
 *
 * Other modules import recordMetricEvent from here to instrument milestones.
 * Analytics query functions are org:manage-gated and intended for operator dashboards.
 */
export {
  recordMetricEvent,
  getWeeklyActiveOrgs,
  getIntakeToReadyLatency,
  getCompletenessAtFirstTouch,
  getRevisionsInsideProduct,
  getOrgMetricsSnapshot,
} from "./service";

export type {
  DealMetricEventType,
  RecordMetricEventInput,
  WeeklyActiveOrgsResult,
  IntakeToReadyLatencyResult,
  CompletenessAtTouchResult,
  RevisionsInsideProductResult,
  OrgMetricsSnapshot,
} from "./types";

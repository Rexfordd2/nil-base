/**
 * Named types for the analytics domain.
 * PRIVATE — do not import from outside this module. Use index.ts exports only.
 *
 * All metrics here correspond 1:1 to PRD success metrics.
 * No speculative fields. No fake aggregates.
 */

export type DealMetricEventType =
  | "INTAKE_STARTED"
  | "REVIEWER_FIRST_TOUCHED"
  | "REVIEWER_FIRST_MUTATION"
  | "PACKET_FIRST_GENERATED"
  | "DEAL_REACHED_READY"
  | "DEAL_REVISED_INTERNALLY";

export interface RecordMetricEventInput {
  orgId: string;
  dealId: string;
  eventType: DealMetricEventType;
  metadataJson?: Record<string, unknown>;
  occurredAt?: Date;
}

// ─── PRD Metric 1: Weekly Active Operator Organizations ───────────────────────

export interface WeeklyActiveOrgsResult {
  /** Number of distinct operator org IDs with at least one actor-attributed audit event
   *  in the last 7 days. ATHLETE-portal-only orgs are excluded (actorUserId is non-null
   *  and the org has a non-ATHLETE membership originating the action). */
  activeOrgCount: number;
  /** ISO week window (Monday–Sunday) this count covers. */
  weekStartIso: string;
  weekEndIso: string;
}

// ─── PRD Metric 2: Intake-to-Ready Latency ────────────────────────────────────

export interface IntakeToReadyLatencySample {
  dealId: string;
  intakeAt: Date;
  readyAt: Date;
  /** Elapsed milliseconds from deal creation to first READY transition. */
  elapsedMs: number;
}

export interface IntakeToReadyLatencyResult {
  /** Median latency in milliseconds across all org deals that have reached READY. */
  medianMs: number | null;
  /** p75 latency in milliseconds. */
  p75Ms: number | null;
  /** Number of deals included in the sample. */
  sampleCount: number;
  samples: IntakeToReadyLatencySample[];
}

// ─── PRD Metric 3: Complete-at-First-Reviewer-Touch ──────────────────────────

export interface CompletenessAtTouchResult {
  /**
   * Percentage (0–100) of deals where completeness passed
   * at the time of the first reviewer touch (REVIEWER_FIRST_TOUCHED event).
   */
  percentComplete: number | null;
  /** Deals where completeness passed at first touch. */
  completeCount: number;
  /** Deals where completeness failed at first touch. */
  incompleteCount: number;
  /** Total deals with a recorded REVIEWER_FIRST_TOUCHED event. */
  totalWithTouchRecorded: number;
}

// ─── PRD Metric 4: Revisions Handled Inside the Product ──────────────────────

export interface RevisionsInsideProductResult {
  /**
   * Number of distinct deals that went through at least one
   * DEAL_REVISED_INTERNALLY metric event (i.e. status reached REVISED).
   */
  dealCount: number;
  /** Total revision events recorded (a deal may revise more than once). */
  totalRevisionEvents: number;
}

// ─── Combined dashboard snapshot ─────────────────────────────────────────────

export interface OrgMetricsSnapshot {
  orgId: string;
  weeklyActiveOrgs: WeeklyActiveOrgsResult;
  intakeToReadyLatency: IntakeToReadyLatencyResult;
  completenessAtTouch: CompletenessAtTouchResult;
  revisionsInsideProduct: RevisionsInsideProductResult;
  computedAt: string;
}

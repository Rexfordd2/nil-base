/**
 * Deal detail page — /dashboard/athletes/[athleteId]/deals/[dealId]
 *
 * Displays the full deal record: terms, parties, deliverables, documents,
 * completeness status, reviewer assignment, risk issues, workflow controls,
 * and deterministic gating feedback.
 *
 * Read requires deal:read. Mutations require deal:update or review:assign/resolve.
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireActiveOrganization } from "@/modules/orgs";
import { getAthleteById } from "@/modules/athletes";
import { getDealById, runCompletenessCheck } from "@/modules/deals";
import { listTimelineEventsForDeal } from "@/modules/timeline";
import {
  addDealPartyAction,
  addDeliverableAction,
  transitionDealStatusAction,
  runCompletenessCheckAction,
} from "@/modules/deals/actions";
import {
  assignReviewerAction,
  createRiskIssueAction,
  resolveRiskIssueAction,
  dismissRiskIssueAction,
} from "@/modules/review/actions";
import {
  getDealReviewState,
  canMarkDealReady,
  canSubmitDeal,
} from "@/modules/review";
import { listOrganizationMembers } from "@/modules/orgs";
import { canPerform } from "@/lib/permissions";
import { DealDocumentUpload } from "@/components/documents/deal-document-upload";
import { getDownloadUrlAction } from "@/modules/deal-documents/actions";
import { getAllowedNextStatuses } from "@/modules/workflow";
import { COMPLETENESS_ISSUE_LABELS } from "@/lib/completeness";
import { getLatestPacketForDeal, canGeneratePacket } from "@/modules/packet-builder";
import { listAiSuggestionsForDealAction, acceptAiSuggestionAction, rejectAiSuggestionAction } from "@/modules/ai-assist/actions";
import type { AiSuggestionRecord } from "@/modules/ai-assist/types";

// ─── Display maps ─────────────────────────────────────────────────────────────

const statusLabel: Record<string, string> = {
  DRAFT: "Draft",
  REVIEW: "In Review",
  NEEDS_INFO: "Needs Info",
  READY: "Ready",
  SUBMITTED: "Submitted",
  REVISED: "Revised",
  CLOSED: "Closed",
};

const statusColor: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-700",
  REVIEW: "bg-blue-100 text-blue-700",
  NEEDS_INFO: "bg-yellow-100 text-yellow-800",
  READY: "bg-green-100 text-green-700",
  SUBMITTED: "bg-purple-100 text-purple-700",
  REVISED: "bg-orange-100 text-orange-700",
  CLOSED: "bg-gray-200 text-gray-500",
};

const categoryLabel: Record<string, string> = {
  ENDORSEMENT: "Endorsement",
  APPEARANCE: "Appearance",
  SOCIAL_MEDIA: "Social Media",
  LICENSING: "Licensing",
  ASSOCIATED_ENTITY: "Associated Entity",
  OTHER: "Other",
};

const sourceTagLabel: Record<string, string> = {
  EMAIL: "Email",
  DM: "DM",
  INTAKE_FORM: "Intake Form",
  DOCUMENT_UPLOAD: "Document Upload",
  MANUAL: "Manual",
};

const compensationLabel: Record<string, string> = {
  FLAT_FEE: "Flat Fee",
  ROYALTY: "Royalty",
  EQUITY: "Equity",
  IN_KIND: "In-Kind",
  HYBRID: "Hybrid",
};

const severityColor: Record<string, string> = {
  LOW: "bg-gray-100 text-gray-600",
  MEDIUM: "bg-yellow-100 text-yellow-700",
  HIGH: "bg-orange-100 text-orange-700",
  CRITICAL: "bg-red-100 text-red-700",
};

const issueStatusColor: Record<string, string> = {
  OPEN: "bg-red-100 text-red-700",
  NEEDS_REVIEW: "bg-yellow-100 text-yellow-700",
  RESOLVED: "bg-green-100 text-green-700",
  DISMISSED: "bg-gray-100 text-gray-500",
};

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatDate(date: Date | null): string {
  if (!date) return "—";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatCurrency(value: number | null): string {
  if (value === null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function DealDetailPage({
  params,
}: {
  params: Promise<{ athleteId: string; dealId: string }>;
}) {
  const { athleteId, dealId } = await params;
  const orgCtx = await requireActiveOrganization();
  const athlete = await getAthleteById(orgCtx.orgId, athleteId);

  if (!athlete) notFound();

  const deal = await getDealById(orgCtx.orgId, dealId);
  if (!deal) notFound();

  const [completeness, reviewState, members, gateReady, gateSubmit, latestPacket, packetGate, timelineEvents, aiSuggestions] =
    await Promise.all([
      runCompletenessCheck(orgCtx.orgId, dealId),
      getDealReviewState(orgCtx.orgId, dealId),
      listOrganizationMembers(orgCtx.orgId),
      canMarkDealReady(orgCtx.orgId, dealId),
      canSubmitDeal(orgCtx.orgId, dealId),
      getLatestPacketForDeal(orgCtx.orgId, dealId),
      canGeneratePacket(orgCtx.orgId, dealId),
      listTimelineEventsForDeal(orgCtx.orgId, dealId),
      listAiSuggestionsForDealAction(orgCtx.orgId, dealId).catch(() => [] as AiSuggestionRecord[]),
    ]);

  const canUpdate = canPerform(orgCtx.role, "deal:update");
  const canReview = canPerform(orgCtx.role, "review:resolve");
  const canAssign = canPerform(orgCtx.role, "review:assign");
  const canGenerate = canPerform(orgCtx.role, "packet:generate");
  const allowedNext = getAllowedNextStatuses(deal.status);

  const assignedReviewer = members.find(
    (m) => m.userId === reviewState.assignedReviewerId,
  );

  // ── Server actions ──────────────────────────────────────────────────────────

  async function handleAddParty(formData: FormData) {
    "use server";
    const result = await addDealPartyAction(orgCtx.orgId, dealId, formData);
    if (result.data) redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
  }

  async function handleAddDeliverable(formData: FormData) {
    "use server";
    const result = await addDeliverableAction(orgCtx.orgId, dealId, formData);
    if (result.data) redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
  }

  async function handleDownload(formData: FormData) {
    "use server";
    const documentId = String(formData.get("documentId") ?? "");
    const result = await getDownloadUrlAction(orgCtx.orgId, documentId);
    if (result.data?.url) redirect(result.data.url);
  }

  async function handleRunCheck(_formData: FormData) {
    "use server";
    await runCompletenessCheckAction(orgCtx.orgId, dealId);
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
  }

  async function handleAssignReviewer(formData: FormData) {
    "use server";
    await assignReviewerAction(orgCtx.orgId, dealId, formData);
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
  }

  async function handleCreateIssue(formData: FormData) {
    "use server";
    await createRiskIssueAction(orgCtx.orgId, dealId, formData);
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Link href="/dashboard/athletes" className="hover:text-gray-700">Athletes</Link>
            <span>/</span>
            <Link href={`/dashboard/athletes/${athleteId}`} className="hover:text-gray-700">
              {athlete.firstName} {athlete.lastName}
            </Link>
            <span>/</span>
            <Link href={`/dashboard/athletes/${athleteId}/deals`} className="hover:text-gray-700">
              Deals
            </Link>
            <span>/</span>
            <span className="text-gray-900">{deal.title}</span>
          </div>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-2xl font-semibold text-gray-900">{deal.title}</h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                statusColor[deal.status] ?? "bg-gray-100 text-gray-700"
              }`}
            >
              {statusLabel[deal.status] ?? deal.status}
            </span>
          </div>
        </div>
        {canUpdate && (
          <Link
            href={`/dashboard/athletes/${athleteId}/deals/${dealId}/edit`}
            className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Edit
          </Link>
        )}
      </div>

      {/* Completeness banner */}
      {!completeness.isComplete && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
          <p className="text-sm font-medium text-yellow-800">Completeness issues</p>
          <ul className="mt-2 space-y-1">
            {completeness.missingFields.map((code) => (
              <li key={code} className="text-sm text-yellow-700">
                · {COMPLETENESS_ISSUE_LABELS[code] ?? code}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Deal terms */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="text-base font-semibold text-gray-900">Deal terms</h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Category</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {categoryLabel[deal.category] ?? deal.category}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Counterparty</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {deal.counterpartyName ?? "—"}
              {deal.counterpartyType ? (
                <span className="ml-1 text-gray-500">({deal.counterpartyType})</span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Source</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {sourceTagLabel[deal.sourceTag] ?? deal.sourceTag}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Compensation</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {formatCurrency(deal.compensationValue)}
              {deal.compensationStructure ? (
                <span className="ml-1 text-gray-500">
                  ({compensationLabel[deal.compensationStructure]})
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Start date</dt>
            <dd className="mt-1 text-sm text-gray-900">{formatDate(deal.startDate)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">End date</dt>
            <dd className="mt-1 text-sm text-gray-900">{formatDate(deal.endDate)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Review due</dt>
            <dd className="mt-1 text-sm text-gray-900">{formatDate(deal.dueDate)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Created</dt>
            <dd className="mt-1 text-sm text-gray-900">{formatDate(deal.createdAt)}</dd>
          </div>
        </dl>
      </div>

      {/* Review status panel */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="text-base font-semibold text-gray-900">Review</h2>

        {/* Assigned reviewer */}
        <div className="mt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Assigned reviewer
          </p>
          {assignedReviewer ? (
            <p className="mt-1 text-sm text-gray-900">
              {assignedReviewer.name}
              <span className="ml-1 text-gray-500">({assignedReviewer.email})</span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-gray-500">No reviewer assigned.</p>
          )}
          {canAssign && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium text-gray-700 hover:text-gray-900">
                {assignedReviewer ? "Change reviewer" : "Assign reviewer"}
              </summary>
              <form action={handleAssignReviewer} className="mt-2 flex gap-2">
                <select
                  name="reviewerUserId"
                  className="flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                  defaultValue={reviewState.assignedReviewerId ?? ""}
                >
                  <option value="">— Unassign —</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700"
                >
                  Save
                </button>
              </form>
            </details>
          )}
        </div>

        {/* Issue counts */}
        <div className="mt-4 flex flex-wrap gap-4">
          <div className="text-sm">
            <span className="font-medium text-red-700">{reviewState.openCount}</span>
            <span className="ml-1 text-gray-500">open</span>
          </div>
          <div className="text-sm">
            <span className="font-medium text-yellow-700">{reviewState.needsReviewCount}</span>
            <span className="ml-1 text-gray-500">needs review</span>
          </div>
          <div className="text-sm">
            <span className="font-medium text-green-700">{reviewState.resolvedCount}</span>
            <span className="ml-1 text-gray-500">resolved</span>
          </div>
          <div className="text-sm">
            <span className="font-medium text-gray-500">{reviewState.dismissedCount}</span>
            <span className="ml-1 text-gray-500">dismissed</span>
          </div>
        </div>
      </div>

      {/* Risk issues */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="text-base font-semibold text-gray-900">Risk issues</h2>

        {reviewState.issues.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">No risk issues recorded yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-gray-100">
            {reviewState.issues.map((issue) => (
              <li key={issue.id} className="py-4 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-gray-900">{issue.type}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                      severityColor[issue.severity] ?? "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {issue.severity}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                      issueStatusColor[issue.status] ?? "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {issue.status.replace("_", " ")}
                  </span>
                </div>
                {issue.note && (
                  <p className="text-sm text-gray-700">
                    <span className="font-medium text-gray-500">Next steps: </span>
                    {issue.note}
                  </p>
                )}
                {issue.resolutionNote && (
                  <p className="text-sm text-gray-600">
                    <span className="font-medium text-gray-500">Resolution: </span>
                    {issue.resolutionNote}
                  </p>
                )}
                <p className="text-xs text-gray-400">Opened {formatDate(issue.createdAt)}</p>

                {/* Resolve / Dismiss inline forms — reviewer only, active issues */}
                {canReview &&
                  (issue.status === "OPEN" || issue.status === "NEEDS_REVIEW") && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      <details>
                        <summary className="cursor-pointer text-xs font-medium text-green-700 hover:text-green-900">
                          Resolve
                        </summary>
                        <form
                          action={async (fd) => {
                            "use server";
                            await resolveRiskIssueAction(orgCtx.orgId, issue.id, fd);
                            redirect(
                              `/dashboard/athletes/${athleteId}/deals/${dealId}`,
                            );
                          }}
                          className="mt-2 space-y-2"
                        >
                          <textarea
                            name="resolutionNote"
                            required
                            rows={2}
                            placeholder="Describe how this issue was resolved"
                            className="block w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-md bg-green-700 px-3 py-1 text-xs font-medium text-white hover:bg-green-800"
                          >
                            Mark resolved
                          </button>
                        </form>
                      </details>

                      <details>
                        <summary className="cursor-pointer text-xs font-medium text-gray-500 hover:text-gray-700">
                          Dismiss
                        </summary>
                        <form
                          action={async (fd) => {
                            "use server";
                            await dismissRiskIssueAction(orgCtx.orgId, issue.id, fd);
                            redirect(
                              `/dashboard/athletes/${athleteId}/deals/${dealId}`,
                            );
                          }}
                          className="mt-2 space-y-2"
                        >
                          <textarea
                            name="resolutionNote"
                            rows={2}
                            placeholder="Rationale for dismissal (optional)"
                            className="block w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-md border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Dismiss issue
                          </button>
                        </form>
                      </details>
                    </div>
                  )}
              </li>
            ))}
          </ul>
        )}

        {/* Add issue form */}
        {canReview && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-gray-700 hover:text-gray-900">
              Add risk issue
            </summary>
            <form action={handleCreateIssue} className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700">
                    Issue type
                  </label>
                  <input
                    name="type"
                    type="text"
                    required
                    placeholder="e.g. MISSING_BUSINESS_PURPOSE"
                    className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700">
                    Severity
                  </label>
                  <select
                    name="severity"
                    defaultValue="MEDIUM"
                    className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">
                  Next-step instructions
                </label>
                <textarea
                  name="note"
                  rows={2}
                  placeholder="What should the team do to resolve this issue?"
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700"
              >
                Add issue
              </button>
            </form>
          </details>
        )}
      </div>

      {/* AI suggestions */}
      {aiSuggestions.length > 0 && (
        <div className="rounded-lg border bg-white p-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-gray-900">AI suggestions</h2>
            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
              {aiSuggestions.filter((s) => s.status === "PENDING_REVIEW").length} pending review
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            AI-extracted terms, clauses, and flags. All output must be reviewed before use.
          </p>
          {(["RED_FLAG", "KEY_TERM", "CLAUSE_EXTRACTION", "FOLLOW_UP_QUESTION", "PACKET_SUMMARY"] as const).map(
            (kind) => {
              const group = aiSuggestions.filter((s) => s.kind === kind);
              if (group.length === 0) return null;
              const kindLabel: Record<string, string> = {
                RED_FLAG: "Red Flags",
                KEY_TERM: "Key Terms",
                CLAUSE_EXTRACTION: "Clauses",
                FOLLOW_UP_QUESTION: "Follow-up Questions",
                PACKET_SUMMARY: "Packet Summary",
              };
              return (
                <div key={kind} className="mt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {kindLabel[kind]}
                  </h3>
                  <ul className="mt-2 divide-y divide-gray-100">
                    {group.map((s) => (
                      <li key={s.id} className="py-3 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-gray-900">{s.label}</span>
                          {s.status === "PENDING_REVIEW" && (
                            <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs font-medium text-blue-700">
                              Pending review
                            </span>
                          )}
                          {s.status === "ACCEPTED" && (
                            <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs font-medium text-green-700">
                              Accepted
                            </span>
                          )}
                          {s.status === "EDITED" && (
                            <span className="rounded bg-teal-100 px-1.5 py-0.5 text-xs font-medium text-teal-700">
                              Accepted (edited)
                            </span>
                          )}
                          {s.status === "REJECTED" && (
                            <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-500">
                              Rejected
                            </span>
                          )}
                          <span className="rounded bg-gray-50 px-1.5 py-0.5 text-xs text-gray-400">
                            AI
                          </span>
                        </div>
                        <p className="text-sm text-gray-700">{s.editedContent ?? s.content}</p>
                        {s.sourceSnippet && (
                          <blockquote className="mt-1 border-l-2 border-blue-200 pl-3 text-xs italic text-gray-500">
                            &ldquo;{s.sourceSnippet}&rdquo;
                          </blockquote>
                        )}
                        {s.reviewerNote && (
                          <p className="text-xs text-gray-500">
                            <span className="font-medium">Reviewer note:</span> {s.reviewerNote}
                          </p>
                        )}
                        {/* Reviewer controls — only for pending suggestions */}
                        {canReview && s.status === "PENDING_REVIEW" && (
                          <div className="flex flex-wrap gap-3 pt-1">
                            <form
                              action={async () => {
                                "use server";
                                await acceptAiSuggestionAction(orgCtx.orgId, s.id);
                                redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
                              }}
                            >
                              <button
                                type="submit"
                                className="rounded-md bg-green-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-green-800"
                              >
                                Accept
                              </button>
                            </form>
                            <details>
                              <summary className="cursor-pointer text-xs font-medium text-teal-700 hover:text-teal-900">
                                Accept with edit
                              </summary>
                              <form
                                action={async (fd) => {
                                  "use server";
                                  const edited = fd.get("editedContent") as string | null;
                                  await acceptAiSuggestionAction(orgCtx.orgId, s.id, edited ?? undefined);
                                  redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
                                }}
                                className="mt-2 space-y-2"
                              >
                                <textarea
                                  name="editedContent"
                                  rows={3}
                                  defaultValue={s.content}
                                  className="block w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  className="rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800"
                                >
                                  Accept edited version
                                </button>
                              </form>
                            </details>
                            <details>
                              <summary className="cursor-pointer text-xs font-medium text-gray-500 hover:text-gray-700">
                                Reject
                              </summary>
                              <form
                                action={async (fd) => {
                                  "use server";
                                  const note = fd.get("reviewerNote") as string | null;
                                  await rejectAiSuggestionAction(orgCtx.orgId, s.id, note ?? undefined);
                                  redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
                                }}
                                className="mt-2 space-y-2"
                              >
                                <input
                                  name="reviewerNote"
                                  type="text"
                                  placeholder="Reason for rejection (optional)"
                                  className="block w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  className="rounded-md border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                                >
                                  Reject suggestion
                                </button>
                              </form>
                            </details>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            },
          )}
        </div>
      )}

      {/* Deal parties */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="text-base font-semibold text-gray-900">Deal parties</h2>
        {deal.parties.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">No parties added yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {deal.parties.map((p) => (
              <li key={p.id} className="flex items-start gap-3 text-sm">
                <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                  {p.role}
                </span>
                <span className="font-medium text-gray-900">{p.name}</span>
                {p.email && <span className="text-gray-500">{p.email}</span>}
                {p.phone && <span className="text-gray-500">{p.phone}</span>}
              </li>
            ))}
          </ul>
        )}
        {canUpdate && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-gray-700 hover:text-gray-900">
              Add party
            </summary>
            <form action={handleAddParty} className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  name="name"
                  type="text"
                  required
                  placeholder="Name"
                  className="rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                />
                <input
                  name="role"
                  type="text"
                  required
                  placeholder="Role (e.g. Counterparty)"
                  className="rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                />
                <input
                  name="email"
                  type="email"
                  placeholder="Email (optional)"
                  className="rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                />
                <input
                  name="phone"
                  type="text"
                  placeholder="Phone (optional)"
                  className="rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700"
              >
                Add party
              </button>
            </form>
          </details>
        )}
      </div>

      {/* Deliverables */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="text-base font-semibold text-gray-900">Deliverables</h2>
        {deal.deliverables.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">No deliverables added yet.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {deal.deliverables.map((d) => (
              <li key={d.id} className="flex items-center justify-between text-sm">
                <span
                  className={
                    d.completionState === "COMPLETE"
                      ? "text-gray-400 line-through"
                      : "text-gray-900"
                  }
                >
                  {d.title}
                  {d.dueDate && (
                    <span className="ml-2 text-gray-500">
                      due {formatDate(d.dueDate)}
                    </span>
                  )}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    d.completionState === "COMPLETE"
                      ? "bg-green-100 text-green-700"
                      : d.completionState === "WAIVED"
                        ? "bg-gray-100 text-gray-500"
                        : "bg-yellow-100 text-yellow-700"
                  }`}
                >
                  {d.completionState}
                </span>
              </li>
            ))}
          </ul>
        )}
        {canUpdate && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-gray-700 hover:text-gray-900">
              Add deliverable
            </summary>
            <form action={handleAddDeliverable} className="mt-3 flex gap-3">
              <input
                name="title"
                type="text"
                required
                placeholder="Deliverable title"
                className="flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
              />
              <input
                name="dueDate"
                type="date"
                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700"
              >
                Add
              </button>
            </form>
          </details>
        )}
      </div>

      {/* Documents */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="text-base font-semibold text-gray-900">Documents</h2>
        {deal.documents.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">No documents attached yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-gray-100">
            {deal.documents.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between py-2 text-sm">
                <span className="text-gray-900">{doc.filename}</span>
                <span className="flex items-center gap-3 text-xs text-gray-500">
                  <span>
                    {(doc.sizeBytes / 1024).toFixed(1)} KB · {doc.extractionStatus}
                  </span>
                  <form action={handleDownload}>
                    <input type="hidden" name="documentId" value={doc.id} />
                    <button type="submit" className="font-medium text-gray-700 underline">
                      Download
                    </button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        )}
        {canUpdate ? (
          <DealDocumentUpload orgId={orgCtx.orgId} dealId={dealId} athleteId={athleteId} />
        ) : (
          <p className="mt-3 text-sm text-gray-500">You can view documents. Uploads require an advisor.</p>
        )}
      </div>

      {/* Packet prep */}
      <div className="rounded-lg border bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Submission packet</h2>
          <Link
            href={`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`}
            className="text-sm font-medium text-gray-700 hover:text-gray-900"
          >
            {latestPacket ? "View packet →" : "Packet prep →"}
          </Link>
        </div>

        {latestPacket ? (
          <div className="mt-3 space-y-1">
            <p className="text-sm text-gray-900">
              Version {latestPacket.version} generated on{" "}
              {latestPacket.createdAt.toLocaleDateString("en-US", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })}
            </p>
            <p className="text-sm text-gray-500">
              {latestPacket.includedDocumentIds.length} document
              {latestPacket.includedDocumentIds.length === 1 ? "" : "s"} included
              {latestPacket.dealRevisionNumber != null
                ? ` · Deal revision #${latestPacket.dealRevisionNumber}`
                : ""}
            </p>
            {latestPacket.evidenceChecklistJson?.isReady ? (
              <span className="inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                Evidence ready
              </span>
            ) : (
              <span className="inline-block rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-700">
                Evidence gaps present
              </span>
            )}
            {latestPacket.exportedAt && (
              <span className="ml-2 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                Exported
              </span>
            )}
          </div>
        ) : (
          <div className="mt-3">
            <p className="text-sm text-gray-500">No packet generated yet.</p>
            {canGenerate && !packetGate.allowed && (
              <ul className="mt-2 space-y-0.5">
                {packetGate.reasons.map((r, i) => (
                  <li key={i} className="text-xs text-yellow-700">
                    · {r}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Workflow transitions */}
      {canUpdate && allowedNext.length > 0 && deal.status !== "CLOSED" && (
        <div className="rounded-lg border bg-white p-6">
          <h2 className="text-base font-semibold text-gray-900">Move deal forward</h2>
          <p className="mt-1 text-sm text-gray-500">
            Current status: <strong>{statusLabel[deal.status]}</strong>
          </p>

          {/* Show gating denial reasons for READY and SUBMITTED transitions */}
          {allowedNext.includes("READY") && !gateReady.allowed && (
            <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-medium text-red-800">Cannot mark Ready yet:</p>
              <ul className="mt-1 space-y-0.5">
                {gateReady.reasons.map((r, i) => (
                  <li key={i} className="text-sm text-red-700">· {r}</li>
                ))}
              </ul>
            </div>
          )}

          {allowedNext.includes("SUBMITTED") && !gateSubmit.allowed && (
            <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-medium text-red-800">Cannot submit yet:</p>
              <ul className="mt-1 space-y-0.5">
                {gateSubmit.reasons.map((r, i) => (
                  <li key={i} className="text-sm text-red-700">· {r}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            {allowedNext.map((next) => {
              const blocked =
                (next === "READY" && !gateReady.allowed) ||
                (next === "SUBMITTED" && !gateSubmit.allowed);
              return (
                <form
                  key={next}
                  action={async (fd) => {
                    "use server";
                    const result = await transitionDealStatusAction(
                      orgCtx.orgId,
                      dealId,
                      fd,
                    );
                    if (result.data) {
                      redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}`);
                    }
                  }}
                >
                  <input type="hidden" name="toStatus" value={next} />
                  <button
                    type="submit"
                    disabled={blocked}
                    className={`rounded-md border px-4 py-2 text-sm font-medium ${
                      blocked
                        ? "cursor-not-allowed border-gray-200 text-gray-400"
                        : "border-gray-300 text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    Move to {statusLabel[next] ?? next}
                  </button>
                </form>
              );
            })}
          </div>
        </div>
      )}

      {/* Completeness check */}
      {canUpdate && (
        <div className="rounded-lg border bg-white p-6">
          <h2 className="text-base font-semibold text-gray-900">Completeness check</h2>
          <p className="mt-1 text-sm text-gray-500">
            Run a deterministic check to see if all required fields are present.
          </p>
          <form action={handleRunCheck} className="mt-3">
            <button
              type="submit"
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Run check
            </button>
          </form>
        </div>
      )}

      {/* Deal timeline */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="text-base font-semibold text-gray-900">Activity timeline</h2>
        {timelineEvents.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">No timeline events yet.</p>
        ) : (
          <ol className="mt-4 space-y-3">
            {timelineEvents.map((evt) => (
              <li key={evt.id} className="flex gap-3 text-sm">
                <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-gray-300 ring-2 ring-white" />
                <div>
                  <p className="font-medium text-gray-900">
                    {evt.eventType.replace(/_/g, " ")}
                  </p>
                  {evt.note && (
                    <p className="text-gray-600">{evt.note}</p>
                  )}
                  <p className="text-xs text-gray-400">
                    {evt.occurredAt.toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Footer links */}
      <div className="flex gap-6 text-sm text-gray-500">
        <Link
          href={`/dashboard/athletes/${athleteId}/deals/${dealId}/edit`}
          className="hover:text-gray-700"
        >
          View edit history →
        </Link>
        <Link
          href={`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`}
          className="hover:text-gray-700"
        >
          View packet →
        </Link>
      </div>
    </div>
  );
}

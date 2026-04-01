/**
 * Packet prep page — /dashboard/athletes/[athleteId]/deals/[dealId]/packet
 *
 * Shows the latest generated packet: evidence checklist, document manifest,
 * structured summary, AI-drafted narrative summary, and follow-up questions.
 * Allows packet generation / regeneration and export marking.
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireActiveOrganization } from "@/modules/orgs";
import { getAthleteById } from "@/modules/athletes";
import { getDealById } from "@/modules/deals";
import {
  getLatestPacketForDeal,
  canGeneratePacket,
  generatePacket,
  regeneratePacket,
} from "@/modules/packet-builder";
import { canPerform } from "@/lib/permissions";
import { listAiSuggestionsForDealAction, acceptAiSuggestionAction, rejectAiSuggestionAction } from "@/modules/ai-assist/actions";
import type { AiSuggestionRecord } from "@/modules/ai-assist/types";

function formatDate(date: Date | string | null): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-US", {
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

export default async function PacketPage({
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

  const [packet, packetGate, aiSuggestions] = await Promise.all([
    getLatestPacketForDeal(orgCtx.orgId, dealId),
    canGeneratePacket(orgCtx.orgId, dealId),
    listAiSuggestionsForDealAction(orgCtx.orgId, dealId).catch(() => [] as AiSuggestionRecord[]),
  ]);

  const canGenerate = canPerform(orgCtx.role, "packet:generate");
  const canReview = canPerform(orgCtx.role, "review:resolve");

  const packetSuggestions = aiSuggestions.filter(
    (s) => s.kind === "PACKET_SUMMARY" || s.kind === "FOLLOW_UP_QUESTION",
  );
  const pendingSummary = packetSuggestions.find(
    (s) => s.kind === "PACKET_SUMMARY" && s.status === "PENDING_REVIEW",
  );
  const pendingQuestions = packetSuggestions.filter(
    (s) => s.kind === "FOLLOW_UP_QUESTION" && s.status === "PENDING_REVIEW",
  );

  async function handleGeneratePacket(_formData: FormData) {
    "use server";
    await generatePacket({ orgId: orgCtx.orgId, dealId });
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
  }

  async function handleRegeneratePacket(_formData: FormData) {
    "use server";
    await regeneratePacket({ orgId: orgCtx.orgId, dealId });
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Link href="/dashboard/athletes" className="hover:text-gray-700">Athletes</Link>
          <span>/</span>
          <Link href={`/dashboard/athletes/${athleteId}`} className="hover:text-gray-700">
            {athlete.firstName} {athlete.lastName}
          </Link>
          <span>/</span>
          <Link href={`/dashboard/athletes/${athleteId}/deals/${dealId}`} className="hover:text-gray-700">
            {deal.title}
          </Link>
          <span>/</span>
          <span className="text-gray-900">Packet</span>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-gray-900">Submission packet</h1>
          <Link
            href={`/dashboard/athletes/${athleteId}/deals/${dealId}`}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            ← Back to deal
          </Link>
        </div>
      </div>

      {/* Generate / regenerate */}
      {canGenerate && (
        <div className="rounded-lg border bg-white p-6">
          {!packet ? (
            <>
              <h2 className="text-base font-semibold text-gray-900">Generate packet</h2>
              <p className="mt-1 text-sm text-gray-500">
                Build a structured submission packet from the deal record.
              </p>
              {!packetGate.allowed && (
                <ul className="mt-3 space-y-0.5">
                  {(packetGate as { allowed: false; reasons: string[] }).reasons.map((r, i) => (
                    <li key={i} className="text-xs text-yellow-700">· {r}</li>
                  ))}
                </ul>
              )}
              <form action={handleGeneratePacket} className="mt-4">
                <button
                  type="submit"
                  disabled={!packetGate.allowed}
                  className={`rounded-md px-4 py-2 text-sm font-medium ${
                    packetGate.allowed
                      ? "bg-gray-900 text-white hover:bg-gray-700"
                      : "cursor-not-allowed bg-gray-100 text-gray-400"
                  }`}
                >
                  Generate packet
                </button>
              </form>
            </>
          ) : (
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  Version {packet.version}
                  {packet.exportedAt && (
                    <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                      Exported
                    </span>
                  )}
                </h2>
                <p className="mt-0.5 text-sm text-gray-500">
                  Generated {formatDate(packet.createdAt)} ·{" "}
                  {packet.includedDocumentIds.length} document
                  {packet.includedDocumentIds.length === 1 ? "" : "s"} included
                </p>
              </div>
              <form action={handleRegeneratePacket}>
                <button
                  type="submit"
                  className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Regenerate
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {!packet && (
        <div className="rounded-lg border bg-white p-6 text-center">
          <p className="text-sm text-gray-500">No packet generated yet.</p>
        </div>
      )}

      {packet && (
        <>
          {/* Evidence checklist */}
          {packet.evidenceChecklistJson && (
            <div className="rounded-lg border bg-white p-6">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-gray-900">Evidence checklist</h2>
                {packet.evidenceChecklistJson.isReady ? (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                    Ready
                  </span>
                ) : (
                  <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-700">
                    Gaps present
                  </span>
                )}
              </div>

              {packet.evidenceChecklistJson.blocking.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-red-600">Blocking</h3>
                  <ul className="mt-2 space-y-1">
                    {packet.evidenceChecklistJson.blocking.map((item) => (
                      <li key={item.code} className="flex items-start gap-2 text-sm">
                        <span className="mt-0.5 text-red-500">✕</span>
                        <span>
                          <span className="font-medium text-gray-900">{item.label}</span>
                          {item.detail && <span className="ml-1 text-gray-500">— {item.detail}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {packet.evidenceChecklistJson.missing.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-yellow-600">Missing (non-blocking)</h3>
                  <ul className="mt-2 space-y-1">
                    {packet.evidenceChecklistJson.missing.map((item) => (
                      <li key={item.code} className="flex items-start gap-2 text-sm">
                        <span className="mt-0.5 text-yellow-500">△</span>
                        <span>
                          <span className="font-medium text-gray-900">{item.label}</span>
                          {item.detail && <span className="ml-1 text-gray-500">— {item.detail}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {packet.evidenceChecklistJson.present.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-green-600">Present</h3>
                  <ul className="mt-2 space-y-1">
                    {packet.evidenceChecklistJson.present.map((item) => (
                      <li key={item.code} className="flex items-start gap-2 text-sm text-gray-500">
                        <span className="mt-0.5 text-green-500">✓</span>
                        <span>{item.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {packet.evidenceChecklistJson.followUps.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-orange-600">Follow-up items</h3>
                  <ul className="mt-2 space-y-1">
                    {packet.evidenceChecklistJson.followUps.map((item) => (
                      <li key={item.code} className="flex items-start gap-2 text-sm">
                        <span
                          className={`mt-0.5 rounded px-1 text-xs font-medium ${
                            item.severity === "CRITICAL" || item.severity === "HIGH"
                              ? "bg-red-100 text-red-700"
                              : "bg-yellow-100 text-yellow-700"
                          }`}
                        >
                          {item.severity}
                        </span>
                        <span className="text-gray-700">{item.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* AI narrative summary */}
          <div className="rounded-lg border bg-white p-6">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-gray-900">Narrative summary</h2>
              {packet.narrativeSummaryAiGenerated && (
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-600">AI-assisted</span>
              )}
            </div>

            {packet.narrativeSummary ? (
              <p className="mt-3 text-sm text-gray-700 leading-relaxed">{packet.narrativeSummary}</p>
            ) : pendingSummary ? (
              <div className="mt-3 rounded-md border border-blue-100 bg-blue-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">AI draft — pending review</p>
                <p className="mt-2 text-sm text-gray-800">{pendingSummary.content}</p>
                {pendingSummary.sourceSnippet && (
                  <blockquote className="mt-2 border-l-2 border-blue-200 pl-3 text-xs italic text-gray-500">
                    &ldquo;{pendingSummary.sourceSnippet}&rdquo;
                  </blockquote>
                )}
                {canReview && (
                  <div className="mt-3 flex flex-wrap gap-3">
                    <form
                      action={async () => {
                        "use server";
                        await acceptAiSuggestionAction(orgCtx.orgId, pendingSummary.id);
                        redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
                      }}
                    >
                      <button
                        type="submit"
                        className="rounded-md bg-green-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-800"
                      >
                        Accept summary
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
                          await acceptAiSuggestionAction(orgCtx.orgId, pendingSummary.id, edited ?? undefined);
                          redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
                        }}
                        className="mt-2 space-y-2"
                      >
                        <textarea
                          name="editedContent"
                          rows={4}
                          defaultValue={pendingSummary.content}
                          className="block w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                        >
                          Accept edited version
                        </button>
                      </form>
                    </details>
                    <form
                      action={async (fd) => {
                        "use server";
                        const note = fd.get("reviewerNote") as string | null;
                        await rejectAiSuggestionAction(orgCtx.orgId, pendingSummary.id, note ?? undefined);
                        redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
                      }}
                    >
                      <button
                        type="submit"
                        className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        Reject
                      </button>
                    </form>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-gray-500">
                No narrative summary yet. AI drafting runs automatically after packet generation.
              </p>
            )}
          </div>

          {/* AI follow-up questions */}
          {pendingQuestions.length > 0 && (
            <div className="rounded-lg border bg-white p-6">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-gray-900">Follow-up questions</h2>
                <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-700">
                  AI suggested
                </span>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                AI-identified gaps in the submission. Review and action as needed.
              </p>
              <ul className="mt-4 divide-y divide-gray-100">
                {pendingQuestions.map((q) => (
                  <li key={q.id} className="py-3 space-y-1">
                    <p className="text-sm font-medium text-gray-900">{q.content}</p>
                    <p className="text-xs text-gray-500">
                      Missing field: <span className="font-medium">{q.label.replace("Follow-up: ", "")}</span>
                    </p>
                    {canReview && (
                      <div className="flex gap-2 pt-1">
                        <form
                          action={async () => {
                            "use server";
                            await acceptAiSuggestionAction(orgCtx.orgId, q.id);
                            redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
                          }}
                        >
                          <button
                            type="submit"
                            className="rounded-md bg-green-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-green-800"
                          >
                            Acknowledge
                          </button>
                        </form>
                        <form
                          action={async () => {
                            "use server";
                            await rejectAiSuggestionAction(orgCtx.orgId, q.id);
                            redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
                          }}
                        >
                          <button
                            type="submit"
                            className="rounded-md border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Dismiss
                          </button>
                        </form>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Packet summary — structured data */}
          {packet.summaryJson && (
            <div className="rounded-lg border bg-white p-6">
              <h2 className="text-base font-semibold text-gray-900">Packet contents</h2>

              {/* Deal summary */}
              <div className="mt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Deal</h3>
                <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-gray-400">Category</dt>
                    <dd className="text-sm text-gray-900">{packet.summaryJson.deal.category}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-400">Counterparty</dt>
                    <dd className="text-sm text-gray-900">{packet.summaryJson.deal.counterpartyName ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-400">Compensation</dt>
                    <dd className="text-sm text-gray-900">
                      {formatCurrency(packet.summaryJson.deal.compensationValue)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-400">Start</dt>
                    <dd className="text-sm text-gray-900">{formatDate(packet.summaryJson.deal.startDate)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-400">End</dt>
                    <dd className="text-sm text-gray-900">{formatDate(packet.summaryJson.deal.endDate)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-400">Status</dt>
                    <dd className="text-sm text-gray-900">{packet.summaryJson.deal.status}</dd>
                  </div>
                </dl>
              </div>

              {/* Issues */}
              {packet.summaryJson.issues.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Risk issues ({packet.summaryJson.issues.length})
                  </h3>
                  <ul className="mt-2 space-y-1">
                    {packet.summaryJson.issues.map((issue) => (
                      <li key={issue.id} className="flex items-start gap-2 text-sm">
                        <span
                          className={`mt-0.5 rounded px-1.5 py-0.5 text-xs font-medium ${
                            issue.severity === "CRITICAL"
                              ? "bg-red-100 text-red-700"
                              : issue.severity === "HIGH"
                                ? "bg-orange-100 text-orange-700"
                                : issue.severity === "MEDIUM"
                                  ? "bg-yellow-100 text-yellow-700"
                                  : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {issue.severity}
                        </span>
                        <span className="text-gray-700">
                          {issue.type}
                          <span
                            className={`ml-1 text-xs ${
                              issue.status === "RESOLVED"
                                ? "text-green-600"
                                : issue.status === "DISMISSED"
                                  ? "text-gray-400"
                                  : "text-red-600"
                            }`}
                          >
                            ({issue.status.toLowerCase().replace("_", " ")})
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Deliverables */}
              {packet.summaryJson.deliverables.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Deliverables ({packet.summaryJson.deliverables.length})
                  </h3>
                  <ul className="mt-2 space-y-1">
                    {packet.summaryJson.deliverables.map((d) => (
                      <li key={d.id} className="flex items-center justify-between text-sm">
                        <span
                          className={d.completionState === "COMPLETE" ? "text-gray-400 line-through" : "text-gray-700"}
                        >
                          {d.title}
                        </span>
                        <span className="text-xs text-gray-400">{d.completionState}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Document manifest */}
          {packet.manifestJson && packet.manifestJson.documents.length > 0 && (
            <div className="rounded-lg border bg-white p-6">
              <h2 className="text-base font-semibold text-gray-900">
                Documents ({packet.manifestJson.totalCount})
              </h2>
              <ul className="mt-4 divide-y divide-gray-100">
                {packet.manifestJson.documents.map((doc) => (
                  <li key={doc.id} className="flex items-center justify-between py-2 text-sm">
                    <span className="text-gray-900">{doc.filename}</span>
                    <div className="flex items-center gap-3 text-xs text-gray-500">
                      <span>{(doc.sizeBytes / 1024).toFixed(1)} KB</span>
                      <span
                        className={
                          doc.extractionStatus === "DONE"
                            ? "text-green-600"
                            : doc.extractionStatus === "FAILED"
                              ? "text-red-600"
                              : "text-yellow-600"
                        }
                      >
                        {doc.extractionStatus}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

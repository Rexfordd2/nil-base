/**
 * Packet detail page — /dashboard/athletes/[athleteId]/deals/[dealId]/packet
 *
 * Displays the latest packet (or version history), evidence checklist,
 * document manifest, summary sections, and generate/regenerate actions.
 *
 * Data reads require deal:read. Generating a packet requires packet:generate.
 * No AI text is shown. All content is deterministic from system-of-record data.
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireActiveOrganization } from "@/modules/orgs";
import { getAthleteById } from "@/modules/athletes";
import { getDealById } from "@/modules/deals";
import {
  getLatestPacketForDeal,
  listPacketsForDeal,
  canGeneratePacket,
} from "@/modules/packet-builder";
import {
  generatePacketAction,
  regeneratePacketAction,
  markPacketExportedAction,
} from "@/modules/packet-builder/actions";
import { canPerform } from "@/lib/permissions";
import type {
  EvidenceChecklist,
  PacketSummaryJson,
  PacketManifest,
} from "@/modules/packet-builder";
import { listPacketExports } from "@/modules/exports";
import {
  generatePacketExportAction,
  generateAuditCsvExportAction,
} from "@/modules/exports/actions";
import { listSubmittedEvidenceForDeal } from "@/modules/portal";
import type { ExportArtifactRecord } from "@/modules/exports";
import type { PortalTaskSummary } from "@/modules/portal";

// ─── Display helpers ───────────────────────────────────────────────────────────

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const severityColor: Record<string, string> = {
  LOW: "bg-gray-100 text-gray-600",
  MEDIUM: "bg-yellow-100 text-yellow-700",
  HIGH: "bg-orange-100 text-orange-700",
  CRITICAL: "bg-red-100 text-red-700",
};

// ─── Section components ────────────────────────────────────────────────────────

function SummarySection({ summary }: { summary: PacketSummaryJson }) {
  return (
    <div className="space-y-6">
      {/* Athlete */}
      <div className="rounded-lg border bg-white p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Athlete</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-gray-500">Name</dt>
            <dd className="text-sm font-medium text-gray-900">{summary.athlete.fullName}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Sport</dt>
            <dd className="text-sm text-gray-900">{summary.athlete.sport}</dd>
          </div>
          {summary.athlete.position && (
            <div>
              <dt className="text-xs text-gray-500">Position</dt>
              <dd className="text-sm text-gray-900">{summary.athlete.position}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-gray-500">Eligibility</dt>
            <dd className="text-sm text-gray-900">{summary.athlete.eligibilityStatus}</dd>
          </div>
          {summary.athlete.currentSchool && (
            <div>
              <dt className="text-xs text-gray-500">Current school</dt>
              <dd className="text-sm text-gray-900">{summary.athlete.currentSchool}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Deal terms */}
      <div className="rounded-lg border bg-white p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Deal terms</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-gray-500">Title</dt>
            <dd className="text-sm font-medium text-gray-900">{summary.deal.title}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Category</dt>
            <dd className="text-sm text-gray-900">{summary.deal.category}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Counterparty</dt>
            <dd className="text-sm text-gray-900">
              {summary.deal.counterpartyName ?? "—"}
              {summary.deal.counterpartyType && (
                <span className="ml-1 text-gray-400">({summary.deal.counterpartyType})</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Compensation</dt>
            <dd className="text-sm text-gray-900">
              {summary.deal.compensationValue != null
                ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
                    summary.deal.compensationValue,
                  )
                : "—"}
              {summary.deal.compensationStructure && (
                <span className="ml-1 text-gray-400">({summary.deal.compensationStructure})</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Start date</dt>
            <dd className="text-sm text-gray-900">{formatDate(summary.deal.startDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">End date</dt>
            <dd className="text-sm text-gray-900">{formatDate(summary.deal.endDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Status</dt>
            <dd className="text-sm text-gray-900">{summary.deal.status}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Source</dt>
            <dd className="text-sm text-gray-900">{summary.deal.sourceTag}</dd>
          </div>
          {summary.deal.dealRevisionNumber != null && (
            <div>
              <dt className="text-xs text-gray-500">Revision at generation</dt>
              <dd className="text-sm text-gray-900">#{summary.deal.dealRevisionNumber}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Deliverables */}
      <div className="rounded-lg border bg-white p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Deliverables ({summary.deliverables.length})
        </h3>
        {summary.deliverables.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">No deliverables at time of generation.</p>
        ) : (
          <ul className="mt-3 divide-y divide-gray-100">
            {summary.deliverables.map((d) => (
              <li key={d.id} className="flex items-center justify-between py-2 text-sm">
                <span className="text-gray-900">{d.title}</span>
                <div className="flex items-center gap-2">
                  {d.dueDate && (
                    <span className="text-xs text-gray-400">due {formatDate(d.dueDate)}</span>
                  )}
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                      d.completionState === "COMPLETE"
                        ? "bg-green-100 text-green-700"
                        : d.completionState === "WAIVED"
                          ? "bg-gray-100 text-gray-500"
                          : "bg-yellow-100 text-yellow-700"
                    }`}
                  >
                    {d.completionState}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Reviewer context */}
      <div className="rounded-lg border bg-white p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Reviewer context
        </h3>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <div>
            <span className="font-medium text-red-700">{summary.reviewerContext.openIssueCount}</span>
            <span className="ml-1 text-gray-500">open</span>
          </div>
          <div>
            <span className="font-medium text-green-700">{summary.reviewerContext.resolvedIssueCount}</span>
            <span className="ml-1 text-gray-500">resolved</span>
          </div>
          <div>
            <span className="font-medium text-gray-400">{summary.reviewerContext.dismissedIssueCount}</span>
            <span className="ml-1 text-gray-500">dismissed</span>
          </div>
        </div>
        {summary.issues.length > 0 && (
          <ul className="mt-4 divide-y divide-gray-100">
            {summary.issues.map((issue) => (
              <li key={issue.id} className="py-3 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-gray-900">{issue.type}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                      severityColor[issue.severity] ?? "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {issue.severity}
                  </span>
                  <span className="rounded px-1.5 py-0.5 text-xs font-medium bg-gray-100 text-gray-600">
                    {issue.status}
                  </span>
                </div>
                {issue.note && (
                  <p className="text-xs text-gray-600">
                    <span className="font-medium">Next steps:</span> {issue.note}
                  </p>
                )}
                {issue.resolutionNote && (
                  <p className="text-xs text-gray-500">
                    <span className="font-medium">Resolution:</span> {issue.resolutionNote}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function EvidenceChecklistSection({ checklist }: { checklist: EvidenceChecklist }) {
  return (
    <div className="space-y-4">
      {checklist.blocking.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-5">
          <h3 className="text-sm font-semibold text-red-800">
            Blocking gaps ({checklist.blocking.length})
          </h3>
          <p className="mt-1 text-xs text-red-600">
            These items must be resolved before this packet is submission-ready.
          </p>
          <ul className="mt-3 space-y-2">
            {checklist.blocking.map((item) => (
              <li key={item.code} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5 text-red-500">✗</span>
                <div>
                  <span className="font-medium text-red-800">{item.label}</span>
                  {item.detail && (
                    <p className="mt-0.5 text-xs text-red-600">{item.detail}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {checklist.missing.length > 0 && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-5">
          <h3 className="text-sm font-semibold text-yellow-800">
            Missing evidence ({checklist.missing.length})
          </h3>
          <ul className="mt-3 space-y-2">
            {checklist.missing.map((item) => (
              <li key={item.code} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5 text-yellow-500">!</span>
                <div>
                  <span className="font-medium text-yellow-800">{item.label}</span>
                  {item.detail && (
                    <p className="mt-0.5 text-xs text-yellow-700">{item.detail}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {checklist.followUps.length > 0 && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-5">
          <h3 className="text-sm font-semibold text-blue-800">
            Follow-up items ({checklist.followUps.length})
          </h3>
          <ul className="mt-3 space-y-2">
            {checklist.followUps.map((item) => (
              <li key={item.code} className="flex items-start gap-2 text-sm">
                <span
                  className={`mt-0.5 rounded px-1 text-xs font-bold ${
                    severityColor[item.severity] ?? "bg-gray-100 text-gray-600"
                  }`}
                >
                  {item.severity}
                </span>
                <div>
                  <span className="font-medium text-blue-800">{item.label}</span>
                  {item.detail && (
                    <p className="mt-0.5 text-xs text-blue-700">{item.detail}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {checklist.present.length > 0 && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-5">
          <h3 className="text-sm font-semibold text-green-800">
            Present ({checklist.present.length})
          </h3>
          <ul className="mt-3 space-y-1">
            {checklist.present.map((item) => (
              <li key={item.code} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5 text-green-500">✓</span>
                <div>
                  <span className="text-green-800">{item.label}</span>
                  {item.detail && (
                    <p className="mt-0.5 text-xs text-green-700">{item.detail}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {checklist.blocking.length === 0 &&
        checklist.missing.length === 0 &&
        checklist.present.length === 0 && (
          <p className="text-sm text-gray-500">No checklist items found.</p>
        )}
    </div>
  );
}

function DocumentManifestSection({ manifest }: { manifest: PacketManifest }) {
  return (
    <div className="rounded-lg border bg-white p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Documents included ({manifest.totalCount})
        </h3>
        <span className="text-xs text-gray-400">
          Snapshot: {formatDate(manifest.snapshotAt)}
        </span>
      </div>
      {manifest.documents.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">No documents were included.</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100">
          {manifest.documents.map((doc) => (
            <li key={doc.id} className="flex items-center justify-between py-2 text-sm">
              <span className="font-medium text-gray-900">{doc.filename}</span>
              <div className="flex items-center gap-3 text-xs text-gray-400">
                <span>{formatFileSize(doc.sizeBytes)}</span>
                <span>{doc.mimeType}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-medium ${
                    doc.extractionStatus === "DONE"
                      ? "bg-green-100 text-green-700"
                      : doc.extractionStatus === "FAILED"
                        ? "bg-red-100 text-red-600"
                        : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {doc.extractionStatus}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ExportHistorySection({
  exports: exportList,
}: {
  exports: ExportArtifactRecord[];
}) {
  if (exportList.length === 0) {
    return <p className="text-sm text-gray-500">No exports generated yet.</p>;
  }
  return (
    <div className="rounded-lg border bg-white">
      <ul className="divide-y divide-gray-100">
        {exportList.map((ea) => (
          <li key={ea.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <div className="flex items-center gap-3 text-sm">
              <span className="font-medium text-gray-900">
                {ea.type === "PACKET_PDF" ? "Packet JSON Export" : ea.type === "AUDIT_CSV" ? "Audit CSV" : "Record CSV"}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                  ea.status === "READY"
                    ? "bg-green-100 text-green-700"
                    : ea.status === "FAILED"
                      ? "bg-red-100 text-red-700"
                      : "bg-yellow-100 text-yellow-700"
                }`}
              >
                {ea.status}
              </span>
              {ea.failureReason && (
                <span className="text-xs text-red-600">{ea.failureReason}</span>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs text-gray-400">
              {ea.filename && <span>{ea.filename}</span>}
              <span>{ea.createdAt.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PortalTasksSection({ tasks }: { tasks: PortalTaskSummary[] }) {
  if (tasks.length === 0) {
    return <p className="text-sm text-gray-500">No missing-item tasks have been created yet.</p>;
  }
  return (
    <div className="rounded-lg border bg-white">
      <ul className="divide-y divide-gray-100">
        {tasks.map((task) => (
          <li key={task.id} className="px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm">
                <span className="font-medium text-gray-900">{task.title}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                    task.status === "COMPLETE"
                      ? "bg-green-100 text-green-700"
                      : task.status === "REJECTED"
                        ? "bg-red-100 text-red-700"
                        : "bg-yellow-100 text-yellow-700"
                  }`}
                >
                  {task.status}
                </span>
                <span className="text-xs text-gray-400">{task.type}</span>
              </div>
              {task.dueDate && (
                <span className="text-xs text-gray-400">
                  Due {task.dueDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              )}
            </div>
            {task.description && (
              <p className="mt-1 text-xs text-gray-500">{task.description}</p>
            )}
            {task.rejectionReason && (
              <p className="mt-1 text-xs text-red-600">Rejected: {task.rejectionReason}</p>
            )}
            {task.submittedDocuments.length > 0 && (
              <ul className="mt-2 space-y-1">
                {task.submittedDocuments.map((doc) => (
                  <li key={doc.id} className="flex items-center gap-2 text-xs text-gray-600">
                    <span className="rounded bg-gray-100 px-1.5 py-0.5">{doc.mimeType}</span>
                    <span>{doc.filename}</span>
                    <span className="text-gray-400">
                      {doc.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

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

  const [latestPacket, allPackets, gateResult] = await Promise.all([
    getLatestPacketForDeal(orgCtx.orgId, dealId),
    listPacketsForDeal({ orgId: orgCtx.orgId, dealId }),
    canGeneratePacket(orgCtx.orgId, dealId),
  ]);

  const canGenerate = canPerform(orgCtx.role, "packet:generate");
  const canExport = canPerform(orgCtx.role, "export:request");
  const canReviewPortal = canPerform(orgCtx.role, "portal:task:review");

  // Load export history and portal tasks (non-blocking — empty arrays on error)
  const [packetExports, portalTasks] = await Promise.all([
    latestPacket
      ? listPacketExports(orgCtx.orgId, latestPacket.id).catch(() => [])
      : Promise.resolve([]),
    canReviewPortal
      ? listSubmittedEvidenceForDeal(orgCtx.orgId, dealId).catch(() => [])
      : Promise.resolve([]),
  ]);

  // ── Server actions ──────────────────────────────────────────────────────────

  async function handleGenerate(_formData: FormData) {
    "use server";
    const result = await generatePacketAction(orgCtx.orgId, dealId);
    if (result.error) throw new Error(result.error);
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
  }

  async function handleRegenerate(_formData: FormData) {
    "use server";
    const result = await regeneratePacketAction(orgCtx.orgId, dealId);
    if (result.error) throw new Error(result.error);
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
  }

  async function handleMarkExported(formData: FormData) {
    "use server";
    const packetId = formData.get("packetId") as string;
    const result = await markPacketExportedAction(orgCtx.orgId, packetId);
    if (result.error) throw new Error(result.error);
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
  }

  async function handleExportPacket(formData: FormData) {
    "use server";
    const packetId = formData.get("packetId") as string;
    const result = await generatePacketExportAction(
      orgCtx.orgId,
      packetId,
      dealId,
      athleteId,
    );
    if (result.error) throw new Error(result.error);
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
  }

  async function handleExportAuditCsv(_formData: FormData) {
    "use server";
    const result = await generateAuditCsvExportAction(orgCtx.orgId, dealId);
    if (result.error) throw new Error(result.error);
    redirect(`/dashboard/athletes/${athleteId}/deals/${dealId}/packet`);
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Breadcrumb + header */}
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Link href="/dashboard/athletes" className="hover:text-gray-700">Athletes</Link>
          <span>/</span>
          <Link href={`/dashboard/athletes/${athleteId}`} className="hover:text-gray-700">
            {athlete.firstName} {athlete.lastName}
          </Link>
          <span>/</span>
          <Link
            href={`/dashboard/athletes/${athleteId}/deals/${dealId}`}
            className="hover:text-gray-700"
          >
            {deal.title}
          </Link>
          <span>/</span>
          <span className="text-gray-900">Packet</span>
        </div>
        <div className="mt-2 flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">
              Submission Packet
            </h1>
            {latestPacket && (
              <p className="mt-1 text-sm text-gray-500">
                Version {latestPacket.version} ·{" "}
                Generated{" "}
                {latestPacket.createdAt.toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
                {latestPacket.dealRevisionNumber != null && (
                  <> · Deal revision #{latestPacket.dealRevisionNumber}</>
                )}
                {latestPacket.exportedAt && (
                  <span className="ml-2 rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700">
                    Exported
                  </span>
                )}
              </p>
            )}
          </div>
          {canGenerate && (
            <div className="flex gap-2">
              {latestPacket ? (
                <>
                  <form action={handleRegenerate}>
                    <button
                      type="submit"
                      disabled={!gateResult.allowed}
                      className={`rounded-md px-4 py-2 text-sm font-medium ${
                        gateResult.allowed
                          ? "border border-gray-300 text-gray-700 hover:bg-gray-50"
                          : "cursor-not-allowed border border-gray-200 text-gray-400"
                      }`}
                    >
                      Regenerate
                    </button>
                  </form>
                  {canExport && (
                    <>
                      <form action={handleExportPacket}>
                        <input type="hidden" name="packetId" value={latestPacket.id} />
                        <button
                          type="submit"
                          className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          Export packet
                        </button>
                      </form>
                      <form action={handleExportAuditCsv}>
                        <button
                          type="submit"
                          className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          Export audit CSV
                        </button>
                      </form>
                    </>
                  )}
                  {!latestPacket.exportedAt && canGenerate && (
                    <form action={handleMarkExported}>
                      <input type="hidden" name="packetId" value={latestPacket.id} />
                      <button
                        type="submit"
                        className="rounded-md border border-gray-200 px-4 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50"
                      >
                        Mark exported (legacy)
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <form action={handleGenerate}>
                  <button
                    type="submit"
                    disabled={!gateResult.allowed}
                    className={`rounded-md px-4 py-2 text-sm font-medium ${
                      gateResult.allowed
                        ? "bg-gray-900 text-white hover:bg-gray-700"
                        : "cursor-not-allowed bg-gray-200 text-gray-400"
                    }`}
                  >
                    Generate packet
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Denial reasons (if generation is blocked) */}
      {!gateResult.allowed && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm font-medium text-red-800">
            Packet generation is currently blocked:
          </p>
          <ul className="mt-2 space-y-0.5">
            {gateResult.reasons.map((r, i) => (
              <li key={i} className="text-sm text-red-700">
                · {r}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Empty state */}
      {!latestPacket && (
        <div className="rounded-lg border bg-white p-10 text-center">
          <p className="text-sm font-medium text-gray-900">No packet generated yet</p>
          <p className="mt-1 text-sm text-gray-500">
            Generate a packet once all risk issues are resolved and documents are attached.
          </p>
          {canGenerate && gateResult.allowed && (
            <form action={handleGenerate} className="mt-4">
              <button
                type="submit"
                className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
              >
                Generate packet
              </button>
            </form>
          )}
        </div>
      )}

      {/* Packet content */}
      {latestPacket && (
        <div className="space-y-8">
          {/* Evidence checklist (shown first — most actionable) */}
          <section>
            <h2 className="mb-3 text-base font-semibold text-gray-900">
              Evidence checklist
              {latestPacket.evidenceChecklistJson?.isReady && (
                <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                  Ready
                </span>
              )}
              {latestPacket.evidenceChecklistJson &&
                !latestPacket.evidenceChecklistJson.isReady && (
                  <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                    Gaps present
                  </span>
                )}
            </h2>
            {latestPacket.evidenceChecklistJson ? (
              <EvidenceChecklistSection
                checklist={latestPacket.evidenceChecklistJson}
              />
            ) : (
              <p className="text-sm text-gray-500">No checklist data available.</p>
            )}
          </section>

          {/* Packet summary */}
          <section>
            <h2 className="mb-3 text-base font-semibold text-gray-900">Packet summary</h2>
            {latestPacket.summaryJson ? (
              <SummarySection summary={latestPacket.summaryJson} />
            ) : (
              <p className="text-sm text-gray-500">No summary data available.</p>
            )}
          </section>

          {/* Document manifest */}
          <section>
            <h2 className="mb-3 text-base font-semibold text-gray-900">Document manifest</h2>
            {latestPacket.manifestJson ? (
              <DocumentManifestSection manifest={latestPacket.manifestJson} />
            ) : (
              <p className="text-sm text-gray-500">No manifest data available.</p>
            )}
          </section>

          {/* Export history */}
          <section>
            <h2 className="mb-3 text-base font-semibold text-gray-900">Export history</h2>
            <ExportHistorySection exports={packetExports} />
          </section>

          {/* Portal tasks / submitted evidence */}
          {canReviewPortal && (
            <section>
              <h2 className="mb-3 text-base font-semibold text-gray-900">
                Athlete missing-item tasks
              </h2>
              <p className="mb-3 text-xs text-gray-500">
                Tasks created for the athlete and any submitted evidence. Create tasks from
                checklist blocking items using the API or action button.
              </p>
              <PortalTasksSection tasks={portalTasks} />
            </section>
          )}

          {/* Version history */}
          {allPackets.length > 1 && (
            <section>
              <h2 className="mb-3 text-base font-semibold text-gray-900">
                Version history ({allPackets.length} versions)
              </h2>
              <div className="rounded-lg border bg-white">
                <ul className="divide-y divide-gray-100">
                  {allPackets.map((p) => (
                    <li
                      key={p.id}
                      className={`flex items-center justify-between px-5 py-3 text-sm ${
                        p.id === latestPacket.id ? "bg-gray-50" : ""
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-medium text-gray-900">
                          Version {p.version}
                        </span>
                        {p.id === latestPacket.id && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                            Current
                          </span>
                        )}
                        {p.dealRevisionNumber != null && (
                          <span className="text-xs text-gray-400">
                            Deal revision #{p.dealRevisionNumber}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-gray-500">
                        {p.exportedAt && (
                          <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700">
                            Exported
                          </span>
                        )}
                        <span>
                          {p.createdAt.toLocaleDateString("en-US", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                        <span className="text-xs">
                          {p.includedDocumentIds.length} doc
                          {p.includedDocumentIds.length === 1 ? "" : "s"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

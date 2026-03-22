/**
 * Athlete portal task list — /portal/tasks
 *
 * Shows all tasks for the authenticated athlete (scoped to org).
 * Each task shows: title, status, description, submitted documents.
 * APPROVAL_REQUIRED tasks show an "Approve" button.
 * MISSING_EVIDENCE tasks with no documents show a "Submit evidence" link.
 *
 * No direct Prisma calls here. All data via service layer.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { listAthleteTasks } from "@/modules/portal";
import { ForbiddenError, UnauthenticatedError } from "@/lib/errors";
import { approveAthleteActionAction } from "@/modules/portal/actions";
import type { PortalTaskSummary } from "@/modules/portal";

const statusColor: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-700",
  COMPLETE: "bg-green-100 text-green-700",
  REJECTED: "bg-red-100 text-red-700",
};

function TaskCard({
  task,
  orgId,
  approveAction,
}: {
  task: PortalTaskSummary;
  orgId: string;
  approveAction: (formData: FormData) => Promise<void>;
}) {
  const isPending = task.status === "PENDING";
  const needsApproval = task.requiresApproval && task.type === "APPROVAL_REQUIRED" && isPending;
  const needsEvidence = task.type === "MISSING_EVIDENCE" && isPending;

  return (
    <div className="rounded-lg border bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-900">{task.title}</span>
          <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${statusColor[task.status] ?? "bg-gray-100 text-gray-600"}`}>
            {task.status}
          </span>
        </div>
        {task.dueDate && (
          <span className="text-xs text-gray-400">
            Due {task.dueDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </span>
        )}
      </div>

      {task.description && (
        <p className="mt-2 text-sm text-gray-600">{task.description}</p>
      )}

      {task.requestedDocumentLabel && (
        <p className="mt-1 text-xs text-gray-500">
          Required document: <span className="font-medium">{task.requestedDocumentLabel}</span>
        </p>
      )}

      {task.rejectionReason && (
        <div className="mt-2 rounded-md border border-red-100 bg-red-50 px-3 py-2">
          <p className="text-xs text-red-700">
            <span className="font-medium">Rejected:</span> {task.rejectionReason}
          </p>
        </div>
      )}

      {/* Submitted documents */}
      {task.submittedDocuments.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-xs font-medium text-gray-500">Submitted evidence</p>
          <ul className="space-y-1">
            {task.submittedDocuments.map((doc) => (
              <li key={doc.id} className="flex items-center gap-2 text-xs text-gray-600">
                <span className="rounded bg-gray-100 px-1 py-0.5">{doc.mimeType}</span>
                <span>{doc.filename}</span>
                <span className="text-gray-400">
                  {doc.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Actions */}
      {isPending && (
        <div className="mt-4 flex flex-wrap gap-3">
          {needsEvidence && (
            <Link
              href={`/portal/tasks/${task.id}?orgId=${orgId}&dealId=${task.dealId}`}
              className="rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-700"
            >
              Submit evidence
            </Link>
          )}
          {needsApproval && (
            <form action={approveAction}>
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="dealId" value={task.dealId} />
              <button
                type="submit"
                className="rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700"
              >
                Approve
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export default async function PortalTaskListPage({
  searchParams,
}: {
  searchParams: Promise<{ orgId?: string; dealId?: string }>;
}) {
  const { orgId: orgIdParam, dealId } = await searchParams;

  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const resolvedOrgId = orgIdParam ?? user.activeOrganizationId;
  if (!resolvedOrgId) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center">
        <p className="text-sm text-gray-500">Missing organization context. Use your portal link.</p>
      </div>
    );
  }

  let tasks: PortalTaskSummary[];
  try {
    tasks = await listAthleteTasks(resolvedOrgId);
  } catch (err) {
    if (err instanceof UnauthenticatedError) redirect("/sign-in");
    if (err instanceof ForbiddenError) {
      return (
        <div className="rounded-lg border bg-white p-8 text-center">
          <p className="text-sm text-gray-500">You are not linked to an athlete record in this organization.</p>
        </div>
      );
    }
    throw err;
  }

  // Filter to deal if dealId is specified
  const filteredTasks = dealId ? tasks.filter((t) => t.dealId === dealId) : tasks;

  const pending = filteredTasks.filter((t) => t.status === "PENDING");
  const completed = filteredTasks.filter((t) => t.status !== "PENDING");

  async function approveAction(formData: FormData) {
    "use server";
    const taskId = formData.get("taskId") as string;
    const dealIdVal = formData.get("dealId") as string;
    if (!taskId || !dealIdVal) return;
    await approveAthleteActionAction(resolvedOrgId!, taskId, dealIdVal);
    redirect(`/portal/tasks?orgId=${resolvedOrgId}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Your tasks</h1>
        <Link href={`/portal?orgId=${resolvedOrgId}`} className="text-xs text-gray-500 hover:text-gray-700">
          ← Back to portal home
        </Link>
      </div>

      {filteredTasks.length === 0 && (
        <div className="rounded-lg border bg-white p-8 text-center">
          <p className="text-sm font-medium text-gray-900">No tasks</p>
          <p className="mt-1 text-sm text-gray-500">
            Your advisor will create tasks here when additional information is needed.
          </p>
        </div>
      )}

      {pending.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Pending ({pending.length})
          </h2>
          <div className="space-y-3">
            {pending.map((task) => (
              <TaskCard key={task.id} task={task} orgId={resolvedOrgId} approveAction={approveAction} />
            ))}
          </div>
        </section>
      )}

      {completed.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Completed / rejected ({completed.length})
          </h2>
          <div className="space-y-3">
            {completed.map((task) => (
              <TaskCard key={task.id} task={task} orgId={resolvedOrgId} approveAction={approveAction} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * Athlete portal home — /portal
 *
 * Shows the athlete their linked deals and pending task count.
 * Requires: active Clerk session + athlete record linked via Athlete.portalUserId.
 * Data reads: getAthletePortalContext (service layer).
 * No direct Prisma calls here.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAthletePortalContext } from "@/modules/portal";
import { listNotificationsForUser } from "@/modules/notifications";
import { ForbiddenError, UnauthenticatedError } from "@/lib/errors";

export default async function PortalHomePage({
  searchParams,
}: {
  searchParams: Promise<{ orgId?: string }>;
}) {
  const { orgId } = await searchParams;

  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  // orgId must come from the URL until we have a proper portal session mechanism
  const resolvedOrgId = orgId ?? user.activeOrganizationId;
  if (!resolvedOrgId) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center">
        <p className="text-sm font-medium text-gray-900">Organization not found</p>
        <p className="mt-1 text-sm text-gray-500">
          Your advisor needs to send you a portal link that includes your organization ID.
        </p>
      </div>
    );
  }

  let ctx;
  let unreadNotificationCount = 0;
  try {
    ctx = await getAthletePortalContext(resolvedOrgId);
    // Fetch unread notifications for the athlete — non-blocking, swallow errors
    try {
      const notes = await listNotificationsForUser({
        orgId: resolvedOrgId,
        recipientUserId: user.userId,
        unreadOnly: true,
        limit: 20,
      });
      unreadNotificationCount = notes.length;
    } catch {
      // notifications are non-critical
    }
  } catch (err) {
    if (err instanceof UnauthenticatedError) redirect("/sign-in");
    if (err instanceof ForbiddenError) {
      return (
        <div className="rounded-lg border bg-white p-8 text-center">
          <p className="text-sm font-medium text-gray-900">Access denied</p>
          <p className="mt-1 text-sm text-gray-500">
            Your account is not linked to an athlete record in this organization.
            Contact your advisor.
          </p>
        </div>
      );
    }
    throw err;
  }

  return (
    <div className="space-y-6">
      {/* Unread notifications banner */}
      {unreadNotificationCount > 0 && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <p className="text-sm font-medium text-blue-800">
            You have {unreadNotificationCount} new notification
            {unreadNotificationCount === 1 ? "" : "s"} from your advisor.
          </p>
          <p className="mt-0.5 text-xs text-blue-600">
            Contact your advisor for details or check your task list below.
          </p>
        </div>
      )}

      <div>
        <h1 className="text-xl font-semibold text-gray-900">
          {ctx.athleteFirstName} {ctx.athleteLastName}
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          {ctx.pendingTaskCount > 0 ? (
            <span className="font-medium text-yellow-700">
              {ctx.pendingTaskCount} pending task{ctx.pendingTaskCount === 1 ? "" : "s"}
            </span>
          ) : (
            <span className="text-green-700">No pending tasks</span>
          )}
        </p>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link className="text-blue-700 underline" href={`/portal/pathway?orgId=${resolvedOrgId}`}>Your pathway</Link>
        <Link className="text-blue-700 underline" href={`/portal/activity?orgId=${resolvedOrgId}`}>My NIL activity</Link>
        <Link className="text-blue-700 underline" href={`/portal/tasks?orgId=${resolvedOrgId}`}>Tasks</Link>
      </div>

      {/* Quick link to task list */}
      {ctx.pendingTaskCount > 0 && (
        <Link
          href={`/portal/tasks?orgId=${resolvedOrgId}`}
          className="block rounded-lg border border-yellow-200 bg-yellow-50 p-4 hover:bg-yellow-100"
        >
          <p className="text-sm font-medium text-yellow-800">
            You have {ctx.pendingTaskCount} item{ctx.pendingTaskCount === 1 ? "" : "s"} that require{ctx.pendingTaskCount === 1 ? "s" : ""} your attention
          </p>
          <p className="mt-0.5 text-xs text-yellow-600">View your task list →</p>
        </Link>
      )}

      {/* Deals */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Your deals
        </h2>
        {ctx.deals.length === 0 ? (
          <p className="text-sm text-gray-500">No deals have been created for you yet.</p>
        ) : (
          <div className="space-y-2">
            {ctx.deals.map((deal) => (
              <div
                key={deal.id}
                className="flex items-center justify-between rounded-lg border bg-white px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">{deal.title}</p>
                  <p className="text-xs text-gray-500">
                    {deal.category} · {deal.status}
                  </p>
                </div>
                <Link
                  href={`/portal/tasks?orgId=${resolvedOrgId}&dealId=${deal.id}`}
                  className="text-xs text-blue-600 hover:underline"
                >
                  View tasks →
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

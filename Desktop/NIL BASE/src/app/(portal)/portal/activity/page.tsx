import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ForbiddenError, UnauthenticatedError } from "@/lib/errors";
import { requireAthletePortalContext } from "@/lib/auth/require-athlete-portal-context";
import { listAthleteTasks } from "@/modules/portal";
import { listTimelineEventsForAthlete } from "@/modules/timeline";
import { INTERNAL_STATUS_LABELS } from "@/modules/nil-guidance";

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ orgId?: string }>;
}) {
  const { orgId } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const resolvedOrgId = orgId ?? user.activeOrganizationId;
  if (!resolvedOrgId) return <p className="text-sm text-gray-600">An organization link is required.</p>;

  try {
    const portal = await requireAthletePortalContext(resolvedOrgId);
    const [tasks, events] = await Promise.all([
      listAthleteTasks(resolvedOrgId),
      listTimelineEventsForAthlete(resolvedOrgId, portal.athleteId, 30),
    ]);
    const open = tasks.filter((task) => task.status === "PENDING");
    const done = tasks.filter((task) => task.status !== "PENDING");
    return (
      <div className="space-y-6 text-gray-900">
        <h1 className="text-xl font-semibold">My NIL activity</h1>
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Waiting on someone</h2>
          {open.length === 0 ? <p className="mt-2 text-sm">Nothing is assigned to you right now.</p> : (
            <ul className="mt-2 space-y-2">
              {open.map((task) => (
                <li key={task.id} className="rounded-lg border bg-white p-3 text-sm">
                  <p className="font-medium">{task.title}</p>
                  <p>You are responsible for the next step.</p>
                  <Link className="text-blue-700 underline" href={`/portal/tasks/${task.id}?orgId=${resolvedOrgId}`}>Open task</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Completed or returned</h2>
          {done.length === 0 ? <p className="mt-2 text-sm">No completed tasks yet.</p> : (
            <ul className="mt-2 space-y-2 text-sm">
              {done.map((task) => <li key={task.id}>{task.title} · {task.status}</li>)}
            </ul>
          )}
        </section>
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Timeline</h2>
          {events.length === 0 ? <p className="mt-2 text-sm">Offers, reviews, and payments recorded by your organization will show up here.</p> : (
            <ol className="mt-2 space-y-2 text-sm">
              {events.map((event) => (
                <li key={event.id} className="rounded-lg border bg-white p-3">
                  <p className="font-medium">{event.eventType.replaceAll("_", " ")}</p>
                  <p>{event.note ?? "No note"}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
        <p className="text-xs text-gray-500">Deal status labels such as {INTERNAL_STATUS_LABELS.READY} describe internal work. They are not official clearance.</p>
      </div>
    );
  } catch (error) {
    if (error instanceof UnauthenticatedError) redirect("/sign-in");
    if (error instanceof ForbiddenError) return <p className="text-sm text-gray-700">This timeline is limited to the linked athlete.</p>;
    throw error;
  }
}

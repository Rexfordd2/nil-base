import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ForbiddenError, NotFoundError, UnauthenticatedError } from "@/lib/errors";
import { getGuardianView } from "@/modules/family-pathway";
import { INTERNAL_STATUS_LABELS, OFFICIAL_OUTCOME_LABELS } from "@/modules/nil-guidance";

export default async function GuardianPage({
  searchParams,
}: {
  searchParams: Promise<{ orgId?: string; athleteId?: string }>;
}) {
  const { orgId, athleteId } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!orgId || !athleteId) {
    return <p className="text-sm text-gray-700">Open the guardian link from the organization. It includes the organization and athlete. A name on a contact card is not access.</p>;
  }
  try {
    const view = await getGuardianView(orgId, athleteId);
    return (
      <div className="space-y-4 text-gray-900">
        <h1 className="text-xl font-semibold">Guardian view for {view.athlete.firstName}</h1>
        <p className="text-sm text-gray-600">{view.reason} This view does not include another athlete and it does not approve a contract.</p>
        <section className="rounded-lg border bg-white p-4 text-sm">
          <h2 className="font-semibold">Questions still open</h2>
          {view.pathway ? (
            <p className="mt-2">{view.pathway.desiredActivity} · {view.pathway.governingBody} · {view.pathway.division}</p>
          ) : <p className="mt-2">The athlete has not saved a pathway yet.</p>}
        </section>
        <ul className="space-y-2">
          {view.deals.map((deal) => (
            <li key={deal.id} className="rounded-lg border bg-white p-3 text-sm">
              <p className="font-medium">{deal.title}</p>
              <p>Internal: {INTERNAL_STATUS_LABELS[deal.status] ?? deal.status}</p>
              <p>Official: {OFFICIAL_OUTCOME_LABELS[deal.officialOutcome]}</p>
              <p>Counterparty: {deal.counterpartyName ?? "Not named"}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm">Ask a lawyer before anyone signs. Ask the school before a uniform, logo, or facility appears. Keep records of cash and product. NIL Base is not a tax filing service.</p>
        <Link className="text-sm text-blue-700 underline" href="/portal">Athlete task portal</Link>
      </div>
    );
  } catch (error) {
    if (error instanceof UnauthenticatedError) redirect("/sign-in");
    if (error instanceof NotFoundError) return <p className="text-sm text-gray-700">That athlete was not found in this organization.</p>;
    if (error instanceof ForbiddenError) return <p className="text-sm text-gray-700">{error.message}</p>;
    throw error;
  }
}

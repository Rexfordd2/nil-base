import Link from "next/link";
import { redirect } from "next/navigation";
import { PathwayForm } from "@/components/family/pathway-form";
import { getCurrentUser } from "@/lib/auth";
import { ForbiddenError, UnauthenticatedError } from "@/lib/errors";
import { getOwnPathwayAnalysis } from "@/modules/family-pathway";
import { rightsFor } from "@/modules/nil-guidance";

export default async function PathwayPage({
  searchParams,
}: {
  searchParams: Promise<{ orgId?: string }>;
}) {
  const { orgId } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const resolvedOrgId = orgId ?? user.activeOrganizationId;
  if (!resolvedOrgId) {
    return <p className="text-sm text-gray-600">Your advisor needs to include an organization in the portal link.</p>;
  }

  try {
    const pathway = await getOwnPathwayAnalysis(resolvedOrgId);
    const rights = pathway.profile ? rightsFor(pathway.profile) : [
      "Answer the questions first. NIL Base will not guess your age, school, or association.",
      "A high-school rule is not a college rule. A Division I reporting deadline is not applied to every athlete.",
    ];
    return (
      <div className="space-y-6 text-gray-900">
        <div>
          <h1 className="text-xl font-semibold">Your NIL pathway</h1>
          <p className="mt-1 text-sm text-gray-600">
            These questions stay inside your organization. NIL Base does not ask for a tax number or an identity document here.
          </p>
        </div>
        <PathwayForm orgId={resolvedOrgId} initial={pathway.stored} />
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">What this pathway means</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {rights.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>
        <p className="text-sm">
          <Link className="text-blue-700 underline" href={`/portal?orgId=${resolvedOrgId}`}>Back to your tasks</Link>
        </p>
      </div>
    );
  } catch (error) {
    if (error instanceof UnauthenticatedError) redirect("/sign-in");
    if (error instanceof ForbiddenError) {
      return <p className="text-sm text-gray-700">This pathway is available to the linked athlete account. A parent uses the separate guardian link from the organization.</p>;
    }
    throw error;
  }
}

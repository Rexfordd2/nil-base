import Link from "next/link";
import { notFound } from "next/navigation";
import { DealPostureForm } from "@/components/family/deal-posture-form";
import { canPerform } from "@/lib/permissions";
import { analyzeDealForOrg } from "@/modules/family-pathway";
import { requireActiveOrganization } from "@/modules/orgs";
import { INTERNAL_STATUS_LABELS } from "@/modules/nil-guidance";

export default async function UnderstandDealPage({
  params,
}: {
  params: Promise<{ athleteId: string; dealId: string }>;
}) {
  const { athleteId, dealId } = await params;
  const org = await requireActiveOrganization();
  const result = await analyzeDealForOrg(org.orgId, dealId);
  if (result.deal.athleteId !== athleteId) notFound();
  const { analysis } = result;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400">
        <Link className="text-sky-300 underline" href={`/dashboard/athletes/${athleteId}/deals/${dealId}`}>Back to the deal</Link>
      </p>
      <section className="nb-panel space-y-2">
        <p className="nb-kicker">Plain-language check</p>
        <h1 className="text-2xl font-semibold">{result.deal.title}</h1>
        <p className="text-sm text-slate-300">
          Internal status: {INTERNAL_STATUS_LABELS[result.deal.status] ?? result.deal.status}. Completeness {analysis.completenessPercent}%.
          This page does not declare the agreement enforceable or officially cleared.
        </p>
        <p className="text-sm">{analysis.reporting.headline}</p>
        <p className="text-sm text-slate-300">{analysis.reporting.deadlineNote}</p>
      </section>
      <section className="nb-panel space-y-2">
        <h2 className="text-lg font-semibold">Missing and flagged</h2>
        <ul className="space-y-2 text-sm">
          {analysis.missing.map((item) => <li key={item.id}>Missing: {item.label}</li>)}
          {analysis.findings.map((item) => (
            <li key={item.id}>
              <p className="font-medium">{item.severity}: {item.title}</p>
              <p>{item.detail}</p>
              <a className="text-sky-300 underline" href={item.source.url}>{item.source.title}</a>
            </li>
          ))}
        </ul>
      </section>
      <section className="nb-panel space-y-2">
        <h2 className="text-lg font-semibold">Next actions</h2>
        <ul className="space-y-2 text-sm">
          {analysis.checklist.map((item) => (
            <li key={item.id}>{item.label} — {item.owner}. {item.detail}</li>
          ))}
        </ul>
      </section>
      <section className="nb-panel">
        <DealPostureForm
          orgId={org.orgId}
          dealId={dealId}
          canEdit={canPerform(org.role, "deal:update")}
          canRecordOutcome={canPerform(org.role, "review:resolve")}
        />
      </section>
    </div>
  );
}

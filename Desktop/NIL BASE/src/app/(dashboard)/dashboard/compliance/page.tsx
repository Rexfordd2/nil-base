import Link from "next/link";
import { requireActiveOrganization } from "@/modules/orgs";
import { listComplianceQueue } from "@/modules/family-pathway";
import { INTERNAL_STATUS_LABELS, OFFICIAL_OUTCOME_LABELS } from "@/modules/nil-guidance";

export default async function ComplianceQueuePage() {
  const org = await requireActiveOrganization();
  const rows = await listComplianceQueue(org.orgId);

  return (
    <div className="space-y-4">
      <section className="nb-panel space-y-2">
        <p className="nb-kicker">Compliance</p>
        <h1 className="text-2xl font-semibold">Review queue</h1>
        <p className="max-w-3xl text-sm text-slate-300">
          Internal status and official outcome are separate. NIL Base does not submit to NIL Go and will not say a deal is cleared unless an authorized reviewer records the external reference and the evidence they checked.
        </p>
      </section>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">No deals are waiting in this organization.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="nb-panel space-y-2 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{row.title}</p>
                  <p className="text-slate-400">{row.athleteName}</p>
                </div>
                <Link className="text-sky-300 underline" href={`/dashboard/athletes/${row.athleteId}/deals/${row.id}/understand`}>
                  Open deal check
                </Link>
              </div>
              <p>Internal: {INTERNAL_STATUS_LABELS[row.status] ?? row.status}</p>
              <p>Official: {OFFICIAL_OUTCOME_LABELS[row.officialOutcome]}</p>
              <p>Activity: {row.activityPhase === "FULFILLMENT" ? "Fulfillment" : row.activityPhase === "CLOSED" ? "Closed" : "Intake"}</p>
              <p>{row.reporting}</p>
              <p>{row.deadline ? `Weekday estimate ${row.deadline}` : "No dated reporting deadline"}</p>
              <p>Missing: {row.missing.join(", ") || "None of the tracked fields"}</p>
              <p className="text-xs text-slate-400">
                {row.source.classification.replaceAll("_", " ")} · {row.source.organization} · reviewed {row.source.lastReviewed}
              </p>
              <a className="text-xs text-sky-300 underline" href={row.source.url}>{row.source.title}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

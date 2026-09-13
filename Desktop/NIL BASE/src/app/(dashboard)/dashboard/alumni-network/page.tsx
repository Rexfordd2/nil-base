import { canUseNetwork } from "@/modules/alumni-network/access";
import Link from "next/link";
import { requireActiveOrganization } from "@/modules/orgs";
import { getDirectory, getOpportunities } from "@/modules/alumni-network/service";
import {
  KIND_LABELS,
  LANE_KEYS,
  OPPORTUNITY_KINDS,
  STATUSES,
  STATUS_LABELS,
  laneFor,
  type OpportunityKind,
} from "@/modules/alumni-network/catalog";
import { inputClass, Field, Status, formatMoney } from "@/components/alumni-network/ui";

export default async function OpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgId, role } = await requireActiveOrganization();
  const params = await searchParams;
  const f = Object.fromEntries(
    ["q", "programId", "kind", "status", "page", "lane"].flatMap((key) =>
      typeof params[key] === "string" && params[key] ? [[key, params[key]]] : [],
    ),
  );
  const [directory, result] = await Promise.all([getDirectory(orgId), getOpportunities(orgId, f)]);
  const pageUrl = (page: number) => {
    const query = new URLSearchParams(f as Record<string, string>);
    query.set("page", String(page));
    return "?" + query.toString();
  };
  return (
    <div className="space-y-5">
      <form className="grid gap-3 rounded-xl border border-slate-700 bg-slate-900/70 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Search">
          <input
            name="q"
            maxLength={120}
            defaultValue={String(f.q ?? "")}
            placeholder="Role, business, or skill"
            className={inputClass}
          />
        </Field>
        <Field label="Program">
          <select name="programId" defaultValue={String(f.programId ?? "")} className={inputClass}>
            <option value="">All programs</option>
            {directory.programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.sport}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Support type">
          <select name="kind" defaultValue={String(f.kind ?? "")} className={inputClass}>
            <option value="">All types</option>
            {OPPORTUNITY_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Area of support">
          <select name="lane" defaultValue={String(f.lane ?? "")} className={inputClass}>
            <option value="">All areas</option>
            {LANE_KEYS.map((l) => (
              <option key={l} value={l}>
                {
                  {
                    CAREER: "Careers & mentoring",
                    GIVING: "Program giving",
                    BRAND: "Brand partnerships",
                    SERVICE: "Resources & service",
                  }[l]
                }
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select name="status" defaultValue={String(f.status ?? "")} className={inputClass}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        <button
          className="self-end rounded-lg bg-teal-300 px-4 py-2.5 text-sm font-semibold text-slate-950"
          type="submit"
        >
          Find opportunities
        </button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-300">
          {result.total} opportunities · page {result.page}
        </p>
        {canUseNetwork(role, "manage") ? (
          <Link
            href="/dashboard/alumni-network/new"
            className="text-sm font-semibold text-teal-200 underline"
          >
            Add an opportunity
          </Link>
        ) : null}
      </div>
      {result.opportunities.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-600 p-8">
          <h2 className="text-xl font-semibold">No opportunities here yet</h2>
          <p className="mt-2 text-slate-300">
            Add a program and a consenting supporter, then record what they can offer. If you used
            filters, try broadening your search.
          </p>
          <Link
            className="mt-4 inline-block text-teal-200 underline"
            href="/dashboard/alumni-network/directory"
          >
            Open programs and supporters
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {result.opportunities.map((o) => (
            <article
              key={o.id}
              className="flex flex-col gap-4 rounded-xl border border-slate-700 bg-slate-900/70 p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="text-sm text-teal-200">{laneFor(o.kind)}</p>
                <Status value={o.status} />
              </div>
              <div>
                <h2 className="text-xl font-semibold">
                  <Link className="hover:text-teal-200" href={"/dashboard/alumni-network/" + o.id}>
                    {o.title}
                  </Link>
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  {o.program.institution} · {o.program.sport}
                </p>
              </div>
              <p className="line-clamp-3 text-slate-300">{o.description}</p>
              <div className="mt-auto flex flex-wrap justify-between gap-2 border-t border-slate-700 pt-3 text-sm">
                <span>{o.supporter.company ?? o.supporter.name}</span>
                <span className="text-slate-300">
                  {KIND_LABELS[o.kind as OpportunityKind] ?? o.kind}
                  {o.compensationCents !== null
                    ? " · " +
                      formatMoney(o.compensationCents) +
                      (o.compensationBasis === "HOURLY" ? "/hour" : " proposed")
                    : ""}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
      <nav aria-label="Opportunity pages" className="flex gap-5 text-sm text-teal-200">
        {result.page > 1 ? <Link href={pageUrl(result.page - 1)}>Previous</Link> : null}
        {result.page * 30 < result.total ? <Link href={pageUrl(result.page + 1)}>Next</Link> : null}
      </nav>
    </div>
  );
}

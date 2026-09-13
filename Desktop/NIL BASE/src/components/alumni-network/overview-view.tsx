import Link from "next/link";
import type { NetworkOverview } from "@/modules/alumni-network/overview";
import { KIND_LABELS, type OpportunityKind, type LaneKey } from "@/modules/alumni-network/catalog";
import { Panel, Status } from "./ui";

const lanes: Record<
  LaneKey,
  { title: string; description: string; accent: string; number: string }
> = {
  CAREER: {
    title: "Careers & mentoring",
    description: "Turn experience into introductions, jobs and guidance.",
    accent: "text-teal-200",
    number: "01",
  },
  GIVING: {
    title: "Support a program",
    description: "Coordinate gifts through the institution and keep the evidence together.",
    accent: "text-amber-200",
    number: "02",
  },
  BRAND: {
    title: "Build a partnership",
    description: "Bring alumni businesses and athlete opportunities into review.",
    accent: "text-sky-200",
    number: "03",
  },
  SERVICE: {
    title: "Share your resources",
    description: "Connect programs with equipment, expertise and people ready to help.",
    accent: "text-violet-200",
    number: "04",
  },
};
export function OverviewView({ data, canManage }: { data: NetworkOverview; canManage: boolean }) {
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-teal-300/30 bg-gradient-to-br from-teal-950 via-slate-900 to-slate-950 p-6 sm:p-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-teal-200">
            Every connection has a next chapter
          </p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">
            Help your people.
            <br />
            Strengthen your programs.
          </h2>
          <p className="mt-4 max-w-xl leading-relaxed text-slate-300">
            A shared place for alumni, employers and program supporters to turn a good intention
            into a clear next step.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          {canManage ? (
            <Link
              href="/dashboard/alumni-network/new"
              className="rounded-lg bg-teal-300 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-teal-200"
            >
              Add an opportunity
            </Link>
          ) : null}
          <Link
            href="/dashboard/alumni-network/directory"
            className="rounded-lg border border-slate-500 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-teal-300"
          >
            Explore your network
          </Link>
        </div>
      </section>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Active contacts", value: data.contacts },
          { label: "Programs", value: data.programs },
          { label: "In review", value: data.statusCounts.REVIEW ?? 0 },
          { label: "Ready to coordinate", value: data.statusCounts.READY ?? 0 },
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-700 bg-slate-900/70 p-4">
            <p className="text-sm text-slate-300">{m.label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums text-white">{m.value}</p>
          </div>
        ))}
      </div>
      {data.attestationsNeeded > 0 ? (
        <p className="rounded-lg border border-amber-400/40 bg-amber-950/20 p-4 text-sm text-amber-100">
          {data.attestationsNeeded} contact(s) need an adult-consent attestation before new
          coordination.{" "}
          <Link href="/dashboard/alumni-network/directory" className="underline">
            Review contact records
          </Link>
          .
        </p>
      ) : null}
      <section aria-label="Ways to contribute" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data.lanes.map(({ key, count }) => {
          const lane = lanes[key];
          return (
            <Link
              key={key}
              href={"/dashboard/alumni-network?lane=" + key}
              className="group flex flex-col rounded-xl border border-slate-700 bg-slate-900/70 p-5 transition-colors hover:border-teal-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-300"
            >
              <div className="flex items-center justify-between">
                <span className={"text-sm font-semibold " + lane.accent}>{lane.number}</span>
                <span aria-hidden="true" className="text-slate-400">
                  ↗
                </span>
              </div>
              <h3 className="mt-5 text-lg font-semibold text-slate-100">{lane.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-300">
                {lane.description}
              </p>
              <p className={"mt-5 text-sm " + lane.accent}>
                {count} open opportunit{count === 1 ? "y" : "ies"}
              </p>
            </Link>
          );
        })}
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Keep things moving">
          {data.queue.length ? (
            <ol className="divide-y divide-slate-700">
              {data.queue.map((o) => (
                <li key={o.id} className="py-4 first:pt-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs uppercase tracking-wider text-slate-400">
                        {KIND_LABELS[o.kind as OpportunityKind] ?? o.kind} · {o.program.sport}
                      </p>
                      <Link
                        href={"/dashboard/alumni-network/" + o.id}
                        className="mt-1 inline-block font-semibold text-slate-100 underline-offset-4 hover:underline"
                      >
                        {o.title}
                      </Link>
                      <p className="mt-1 text-sm text-slate-300">
                        {o.supporter.name} · {o.program.name}
                      </p>
                      <p className="mt-2 text-xs text-slate-400">
                        {o.status === "NEEDS_INFO"
                          ? "Coordinator: add the requested information"
                          : "Reviewer: assess the offer and record the next step"}
                      </p>
                    </div>
                    <Status value={o.status} />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-600 p-5">
              <p className="font-medium text-slate-200">Your review queue is clear.</p>
              <p className="mt-2 text-sm text-slate-400">
                New offers appear here when submitted for review.
              </p>
            </div>
          )}
          <Link
            href="/dashboard/alumni-network"
            className="mt-5 inline-block text-sm font-semibold text-teal-200 underline"
          >
            View all opportunities
          </Link>
        </Panel>
        <Panel title="Recorded outcomes">
          <p className="mb-4 text-sm text-slate-400">
            Activity entries recorded by your team. Repeated entries can refer to the same person or
            opportunity.
          </p>
          <dl className="space-y-4">
            {[
              { key: "INTERVIEW", label: "Interview updates" },
              { key: "PLACEMENT", label: "Placement updates" },
              { key: "MENTOR_SESSION", label: "Mentoring sessions" },
              { key: "PLEDGE", label: "Pledge records" },
              { key: "RECEIPT_RECORDED", label: "Receipt records" },
              { key: "DELIVERED", label: "Delivery updates" },
            ].map((item) => (
              <div key={item.key} className="flex justify-between gap-3 text-sm">
                <dt className="text-slate-300">{item.label}</dt>
                <dd className="font-semibold tabular-nums text-white">
                  {data.outcomeCounts[item.key] ?? 0}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 border-t border-slate-700 pt-4 text-xs leading-relaxed text-slate-400">
            Receipts and pledges stay separate. A recorded entry does not confirm bank settlement or
            tax treatment.
          </p>
        </Panel>
      </div>
    </div>
  );
}

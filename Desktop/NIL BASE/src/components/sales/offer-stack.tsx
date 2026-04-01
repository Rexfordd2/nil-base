import { salesStyles } from "@/components/sales/styles";

type Offer = {
  name: string;
  description: string;
  forWho: string;
  outcome: string;
};

const offers: Offer[] = [
  {
    name: "Clearance Desk",
    description:
      "Focused deal triage and pre-clearance intelligence to identify exposure before submissions stall.",
    forWho: "For operators with immediate high-risk deal load.",
    outcome: "Faster clarity on what to fix now and what to move forward.",
  },
  {
    name: "Advisor OS",
    description:
      "Core operator workflow across intake, review friction control, evidence package, and revision management.",
    forWho: "For reps, attorneys, and boutique agencies running active books.",
    outcome: "Documented readiness and cleaner submissions under pressure.",
  },
  {
    name: "Enterprise Workflow",
    description:
      "Org-level workflow controls, role clarity, and continuity for larger teams managing multi-athlete operations.",
    forWho: "For collectives and scaled operator groups.",
    outcome: "Consistent process, less operational drift, and stronger defensibility.",
  },
  {
    name: "Benchmark / Comps Add-on",
    description:
      "Context layer for pricing confidence and packet support when justification quality matters.",
    forWho: "For teams needing stronger deal narrative and support materials.",
    outcome: "Better negotiation posture and clearer rationale in review cycles.",
  },
];

export function OfferStack() {
  return (
    <section id="offers" className={salesStyles.section} aria-labelledby="offers-title">
      <div className="max-w-3xl space-y-2.5 sm:space-y-3">
        <p className={salesStyles.kicker}>Offer stack</p>
        <h2 id="offers-title" className={salesStyles.title}>
          Start where the risk is highest
        </h2>
      </div>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        {offers.map((offer) => (
          <article key={offer.name} className={salesStyles.card}>
            <h3 className="text-xl font-semibold text-slate-50">{offer.name}</h3>
            <p className="mt-2 text-sm text-slate-300">{offer.description}</p>
            <p className="mt-4 text-xs font-semibold uppercase tracking-[0.13em] text-slate-400">Who it is for</p>
            <p className="mt-1 text-sm text-slate-300">{offer.forWho}</p>
            <p className="mt-4 text-xs font-semibold uppercase tracking-[0.13em] text-slate-400">Outcome</p>
            <p className="mt-1 text-sm text-slate-300">{offer.outcome}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

import { salesStyles } from "@/components/sales/styles";

const outcomes = [
  {
    title: "Move faster",
    copy: "Shorten cycle time with operator workflow that removes handoff noise and clarifies the next owner action immediately.",
  },
  {
    title: "Submit cleaner",
    copy: "Deliver stronger packets with clearer evidence and fewer missing pieces before review friction compounds.",
  },
  {
    title: "Defend better",
    copy: "Maintain documented readiness, revision history, and approval records that stand up under scrutiny.",
  },
  {
    title: "Stay portable",
    copy: "Protect continuity across transfer windows, school changes, and advisor changes without resetting the operating record.",
  },
];

export function OutcomeGrid() {
  return (
    <section id="outcomes" className={salesStyles.section} aria-labelledby="outcomes-title">
      <div className="max-w-3xl space-y-2.5 sm:space-y-3">
        <p className={salesStyles.kicker}>Outcomes</p>
        <h2 id="outcomes-title" className={salesStyles.title}>
          What serious operators actually get
        </h2>
      </div>

      <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
        {outcomes.map((outcome) => (
          <article key={outcome.title} className={salesStyles.card}>
            <h3 className="text-xl font-semibold text-slate-50">{outcome.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{outcome.copy}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

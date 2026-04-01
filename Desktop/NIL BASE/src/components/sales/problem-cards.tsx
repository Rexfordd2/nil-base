import { salesStyles } from "@/components/sales/styles";

const problems = [
  {
    title: "Review friction",
    body: "Deals get slowed by missing information, unclear ownership, and context gaps that should have been surfaced before review starts.",
  },
  {
    title: "Fragmented records",
    body: "Key details live across inboxes, chats, and stale docs, which weakens continuity during transfer windows and school changes.",
  },
  {
    title: "Weak documentation",
    body: "Revisions become messy, evidence trails break, and operators pay for sloppy workflow long before they notice the cost.",
  },
];

export function ProblemCards() {
  return (
    <section id="problem" className={salesStyles.section} aria-labelledby="problem-title">
      <div className={salesStyles.sectionHeader}>
        <p className={salesStyles.kicker}>The real problem</p>
        <h2 id="problem-title" className={salesStyles.title}>
          A deal does not have to be bad to become expensive.
        </h2>
        <p className={salesStyles.body}>
          Most losses happen in workflow. Missing context slows reviews, fragmented records kill
          leverage, revisions drift without control, and transfer moments break continuity exactly
          when speed and defensibility matter most.
        </p>
      </div>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
        {problems.map((item) => (
          <article key={item.title} className={salesStyles.card}>
            <h3 className="text-lg font-semibold text-slate-100">{item.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

import { salesStyles } from "@/components/sales/styles";

const objections = [
  {
    question: "We already have tools",
    response:
      "Most stacks still leave the operator-side decision workflow fragmented. NIL Base becomes the system of record that connects intake, evidence, revisions, and approvals.",
  },
  {
    question: "We can manage this manually",
    response:
      "Manual can work until pressure spikes. Under speed and scrutiny, undocumented steps and fragmented records become expensive.",
  },
  {
    question: "This sounds like another AI wrapper",
    response:
      "AI is inside the workflow where it earns its place. NIL Base is a transaction workflow product built for defensible outcomes, not a prompt surface.",
  },
  {
    question: "Our workflow is too custom",
    response:
      "Custom process is expected. NIL Base is structured enough to enforce readiness and flexible enough to match how serious operators actually run deals.",
  },
  {
    question: "We do not need software, we need outcomes",
    response:
      "Exactly. The product exists to produce cleaner submissions, faster decisions, and stronger record continuity when real leverage is at stake.",
  },
];

export function ObjectionAccordion() {
  return (
    <section id="objections" className={salesStyles.section} aria-labelledby="objections-title">
      <div className={salesStyles.sectionHeader}>
        <p className={salesStyles.kicker}>Objection handling</p>
        <h2 id="objections-title" className={salesStyles.title}>
          Why serious operators still hesitate - and why they should not
        </h2>
      </div>

      <div className="space-y-2.5 sm:space-y-3">
        {objections.map((item) => (
          <details
            key={item.question}
            className="group rounded-xl border border-slate-800/80 bg-slate-900/45 p-4 transition duration-200 hover:border-slate-700 sm:p-5"
          >
            <summary className="cursor-pointer list-none pr-8 text-sm font-semibold text-slate-100 marker:hidden sm:text-base">
              {item.question}
              <span className="ml-2 inline-block text-blue-300 transition duration-200 group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{item.response}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

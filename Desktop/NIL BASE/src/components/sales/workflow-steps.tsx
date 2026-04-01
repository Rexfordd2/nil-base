import { salesStyles } from "@/components/sales/styles";

const workflowSteps = [
  {
    title: "Intake the deal",
    description:
      "Capture parties, terms, constraints, and supporting docs in one operator workspace before urgency turns into drift.",
  },
  {
    title: "Flag red risks early",
    description:
      "Surface review friction, ownership ambiguity, and clearance red flags before a weak packet creates avoidable delay.",
  },
  {
    title: "Build the evidence package",
    description:
      "Assemble evidence, references, and rationale into a structured package designed for fast downstream review.",
  },
  {
    title: "Manage revisions and approvals",
    description:
      "Track version changes, owner actions, and approval states with documented readiness at each decision point.",
  },
  {
    title: "Preserve the portable athlete record",
    description:
      "Keep continuity across recruiting cycles, transfers, advisor changes, and school changes with defensible chain-of-record.",
  },
];

export function WorkflowSteps() {
  return (
    <section id="workflow" className={salesStyles.section} aria-labelledby="workflow-title">
      <div className="max-w-3xl space-y-2.5 sm:space-y-3">
        <p className={salesStyles.kicker}>What NIL Base does</p>
        <h2 id="workflow-title" className={salesStyles.title}>
          A workflow system of record for deal pressure.
        </h2>
      </div>

      <ol className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-5">
        {workflowSteps.map((step, index) => (
          <li
            key={step.title}
            className="rounded-2xl border border-slate-800/80 bg-gradient-to-b from-blue-500/10 to-slate-900/70 p-5 shadow-lg shadow-slate-950/25 transition duration-200 hover:border-blue-300/35 sm:p-6"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-200/90">
              Step {index + 1}
            </p>
            <h3 className="mt-2 text-base font-semibold text-slate-50 sm:text-lg">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{step.description}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

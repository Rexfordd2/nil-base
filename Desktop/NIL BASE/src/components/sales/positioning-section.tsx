import { salesStyles } from "@/components/sales/styles";

export function PositioningSection() {
  return (
    <section
      id="positioning"
      className={`${salesStyles.panel} relative overflow-hidden`}
      aria-labelledby="positioning-title"
    >
      <div className="pointer-events-none absolute -left-20 top-0 h-56 w-56 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="relative max-w-4xl space-y-3 sm:space-y-4">
        <p className={salesStyles.kicker}>Why NIL Base is different</p>
        <h2 id="positioning-title" className={salesStyles.title}>
          Built for operator-side workflow. Not market costume.
        </h2>
        <p className={salesStyles.body}>
          AI lives inside the workflow for extraction, summarization, packet drafting, and risk
          flags. NIL Base is not positioned as an AI gimmick.
        </p>
        <p className={salesStyles.mutedBody}>
          This is structured transaction infrastructure designed for review, records, continuity,
          and defensibility when real decisions and real money are on the line.
        </p>
      </div>
    </section>
  );
}

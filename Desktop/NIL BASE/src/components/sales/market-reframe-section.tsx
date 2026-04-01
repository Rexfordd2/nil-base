import { salesStyles } from "@/components/sales/styles";

export function MarketReframeSection() {
  return (
    <section
      id="reframe"
      className={`${salesStyles.panel} relative overflow-hidden`}
      aria-labelledby="reframe-title"
    >
      <div className="pointer-events-none absolute -right-20 top-1/2 h-52 w-52 -translate-y-1/2 rounded-full bg-blue-500/10 blur-3xl" />
      <div className="relative max-w-4xl space-y-3 sm:space-y-4">
        <p className={salesStyles.kicker}>Market reframe</p>
        <h2 id="reframe-title" className={salesStyles.title}>
          Most NIL tools solve for schools. NIL Base solves for the operator.
        </h2>
        <p className={salesStyles.body}>
          School-centered systems solve school-centered problems. NIL Base is the advisor-first,
          portable operator-side layer that lives around the decision to sign, revise, or defend a
          deal.
        </p>
        <p className={salesStyles.mutedBody}>
          The workflow is built to preserve continuity across school and advisor changes, so the
          operating record stays intact when pressure is highest.
        </p>
      </div>
    </section>
  );
}

import Link from "next/link";
import { salesStyles } from "@/components/sales/styles";

const proofChips = [
  "Operator-first",
  "Clearance intelligence",
  "Portable records",
  "Built for real deal pressure",
];

export function SalesHero() {
  return (
    <section
      id="top"
      className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/55 px-5 py-6 shadow-2xl shadow-slate-950/60 sm:rounded-3xl sm:px-8 sm:py-9 lg:px-12"
      aria-labelledby="sales-hero-title"
    >
      <div className="pointer-events-none absolute -left-12 top-0 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-indigo-500/15 blur-3xl" />

      <div className="relative max-w-4xl space-y-6 sm:space-y-8">
        <div className="space-y-3 sm:space-y-4">
          <p className={salesStyles.kicker}>
            Independent deal ops and clearance desk
          </p>
          <h1
            id="sales-hero-title"
            className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-slate-50 sm:text-5xl lg:text-6xl"
          >
            From chaos to <span className="text-blue-200">cleared</span>.
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-lg">
            The independent deal ops and clearance desk for reps, sports attorneys, and
            collectives who cannot afford bad submissions.
          </p>
          <p className={salesStyles.mutedBody}>
            NIL Base helps operators intake deals, identify red flags, prepare evidence packages,
            manage revisions, document approvals, and preserve a portable athlete record across
            recruiting, transfer, and school changes.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link
            href="/book-demo"
            aria-label="Book a Clearance Review"
            className={`${salesStyles.primaryButton} w-full sm:w-auto`}
          >
            Book a demo
            <span aria-hidden>{"->"}</span>
          </Link>
          <Link
            href="/how-it-works"
            aria-label="See how it works"
            className={`${salesStyles.secondaryButton} w-full sm:w-auto`}
          >
            See how it works
          </Link>
        </div>

        <ul className="flex flex-wrap gap-2 sm:gap-2.5" aria-label="Proof points">
          {proofChips.map((chip) => (
            <li
              key={chip}
              className="rounded-full border border-slate-700/90 bg-slate-950/75 px-3 py-1.5 text-center text-[11px] font-medium uppercase tracking-[0.11em] text-slate-300"
            >
              {chip}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

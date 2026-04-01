import Link from "next/link";
import { salesStyles } from "@/components/sales/styles";

export function FinalCTA() {
  return (
    <section
      id="final-cta"
      className="relative overflow-hidden rounded-2xl border border-blue-500/35 bg-gradient-to-r from-slate-900/95 via-slate-900/88 to-blue-900/30 px-5 py-7 shadow-2xl shadow-blue-950/20 sm:rounded-3xl sm:px-9 sm:py-11"
      aria-labelledby="final-cta-title"
    >
      <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-blue-500/12 blur-3xl" />
      <div className="relative max-w-4xl space-y-4 sm:space-y-5">
        <h2 id="final-cta-title" className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
          If you handle real NIL deal pressure, stop running the workflow on guesswork.
        </h2>
        <p className="text-sm leading-relaxed text-slate-300 sm:text-lg">
          See where your process breaks, get clarity on the next move, and build a workflow that
          survives scrutiny.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link
            href="/book-demo"
            aria-label="Book a Clearance Review"
            className={`${salesStyles.primaryButton} w-full sm:w-auto`}
          >
            Book a demo
          </Link>
          <Link
            href="/sign-up"
            aria-label="Join private beta waitlist"
            className={`${salesStyles.secondaryButton} w-full sm:w-auto`}
          >
            Join private beta waitlist
          </Link>
        </div>
      </div>
    </section>
  );
}

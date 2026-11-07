"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { FinalCTA } from "@/components/sales/final-cta";
import { MarketReframeSection } from "@/components/sales/market-reframe-section";
import { ObjectionAccordion } from "@/components/sales/objection-accordion";
import { OfferStack } from "@/components/sales/offer-stack";
import { OutcomeGrid } from "@/components/sales/outcome-grid";
import { PositioningSection } from "@/components/sales/positioning-section";
import { ProblemCards } from "@/components/sales/problem-cards";
import { SalesHero } from "@/components/sales/sales-hero";
import { salesStyles } from "@/components/sales/styles";
import { TrustContentSection } from "@/components/sales/trust-content-section";
import { WorkflowSteps } from "@/components/sales/workflow-steps";

const reveal = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-90px" },
  transition: { duration: 0.45 },
};

export function SalesLandingPage() {
  const prefersReducedMotion = useReducedMotion();
  const motionProps = prefersReducedMotion ? {} : reveal;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <a
        href="#top"
        className="sr-only left-4 top-3 z-50 rounded bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-950 focus:not-sr-only focus:absolute"
      >
        Skip to top of page
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-100 sm:text-sm">
              NIL Base
            </p>
            <p className="mt-1 text-xs text-slate-400">Deal ops and clearance intelligence</p>
          </div>
          <div className="hidden items-center gap-4 text-xs text-slate-300 md:flex">
            <Link href="/product" className="hover:text-white">
              Product
            </Link>
            <Link href="/how-it-works" className="hover:text-white">
              How it works
            </Link>
            <Link href="/for-teams" className="hover:text-white">
              For reps, attorneys, collectives
            </Link>
            <Link href="/demo" className="hover:text-white">
              Try the demo
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/sign-in"
              className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 transition hover:border-slate-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 sm:px-3 sm:text-sm"
            >
              Sign in
            </Link>
            <Link
              href="/book-demo"
              className="rounded-md bg-blue-500 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 sm:px-3 sm:text-sm"
            >
              Book demo
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-6 sm:gap-16 sm:px-6 sm:py-10 lg:gap-20 lg:py-14">
        <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-80 w-[44rem] -translate-x-1/2 bg-gradient-to-r from-blue-500/12 via-indigo-500/10 to-slate-900/0 blur-3xl" />
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[540px] bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.11),rgba(2,6,23,0)_60%)]" />

        <motion.div {...motionProps}>
          <SalesHero />
        </motion.div>
        <div className="h-px w-full bg-gradient-to-r from-slate-900 via-slate-700/40 to-slate-900" />
        <motion.div {...motionProps}>
          <ProblemCards />
        </motion.div>
        <motion.div {...motionProps}>
          <MarketReframeSection />
        </motion.div>
        <motion.div {...motionProps}>
          <WorkflowSteps />
        </motion.div>
        <motion.div {...motionProps}>
          <OutcomeGrid />
        </motion.div>
        <motion.div {...motionProps}>
          <PositioningSection />
        </motion.div>
        <motion.div {...motionProps}>
          <OfferStack />
        </motion.div>
        <motion.div {...motionProps}>
          <ObjectionAccordion />
        </motion.div>
        <motion.div {...motionProps}>
          <TrustContentSection />
        </motion.div>
        <motion.div {...motionProps}>
          <FinalCTA />
        </motion.div>

        <div className="flex justify-center pb-2">
          <Link href="/book-demo" className={`${salesStyles.primaryButton} w-full max-w-sm sm:w-auto`}>
            Request private beta access
          </Link>
        </div>
      </main>
    </div>
  );
}

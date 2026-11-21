import Link from "next/link";
import { AthleteHouzeReturnBar } from "@/components/athlete-houze-return-bar";
import { PrivateBetaLink } from "@/components/private-beta-link";

export const metadata = {
  title: "Product | NIL Base",
  description: "Advisor-first NIL deal operations and clearance intelligence.",
};

export default function ProductPage() {
  return (
    <>
      <AthleteHouzeReturnBar />
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-12 sm:px-6">
        <section className="nb-panel p-6">
          <p className="nb-kicker">Product</p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-100">Independent deal ops and clearance intelligence</h1>
          <p className="mt-3 max-w-3xl text-sm text-slate-300">
            NIL Base is built for reps, attorneys, collectives, and operator-led athlete groups that
            need a defensible workflow from intake to clearance.
          </p>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <article className="nb-panel p-5">
            <h2 className="text-lg font-semibold text-slate-100">What it handles</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-300">
              <li>Deal intake with ownership and context captured up front</li>
              <li>Red-flag visibility before weak submissions create delay</li>
              <li>Evidence packet preparation and revision handoff</li>
              <li>Approval and action history with audit traceability</li>
              <li>Portable athlete record continuity across transfer windows</li>
            </ul>
          </article>
          <article className="nb-panel p-5">
            <h2 className="text-lg font-semibold text-slate-100">How AI is used</h2>
            <p className="mt-3 text-sm text-slate-300">
              AI is a copilot inside the workflow for extraction and drafting support. It is not the
              product headline and it does not replace operator judgment.
            </p>
          </article>
        </section>

        <div className="flex flex-wrap gap-3">
          <PrivateBetaLink liveLabel="Book a demo" className="rounded-md bg-blue-500 px-4 py-2 text-sm font-semibold text-white" />
          <Link href="/how-it-works" className="rounded-md border border-slate-600 px-4 py-2 text-sm text-slate-200">
            See how it works
          </Link>
        </div>
      </main>
    </>
  );
}

import { AthleteHouzeReturnBar } from "@/components/athlete-houze-return-bar";
import { PrivateBetaLink } from "@/components/private-beta-link";

export const metadata = {
  title: "How It Works | NIL Base",
  description: "From intake to cleared: advisor-first NIL workflow.",
};

const steps = [
  "Intake the deal with terms, parties, due dates, and source documents.",
  "Identify red flags early and route ownership before review stalls.",
  "Prepare evidence packets with revision history and source context.",
  "Document approvals and preserve decision traceability.",
  "Maintain a portable athlete record through recruiting and transfer changes.",
];

export default function HowItWorksPage() {
  return (
    <>
      <AthleteHouzeReturnBar />
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-12 sm:px-6">
        <section className="nb-panel p-6">
          <p className="nb-kicker">How It Works</p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-100">From chaos to cleared</h1>
          <p className="mt-3 max-w-3xl text-sm text-slate-300">
            NIL Base gives operators one workflow layer for intake, risk handling, revisions, and
            auditable decisions.
          </p>
        </section>

        <ol className="grid gap-3 md:grid-cols-2">
          {steps.map((step, index) => (
            <li key={step} className="nb-panel p-5">
              <p className="nb-kicker">Step {index + 1}</p>
              <p className="mt-2 text-sm text-slate-200">{step}</p>
            </li>
          ))}
        </ol>

        <PrivateBetaLink liveLabel="Book a demo" className="inline-flex rounded-md bg-blue-500 px-4 py-2 text-sm font-semibold text-white" />
      </main>
    </>
  );
}

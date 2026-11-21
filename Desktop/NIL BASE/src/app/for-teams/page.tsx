import { AthleteHouzeReturnBar } from "@/components/athlete-houze-return-bar";
import { PrivateBetaLink } from "@/components/private-beta-link";

export const metadata = {
  title: "For Reps, Attorneys, Collectives | NIL Base",
  description: "NIL Base for advisor-side NIL operators.",
};

export default function ForTeamsPage() {
  return (
    <>
      <AthleteHouzeReturnBar />
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-12 sm:px-6">
        <section className="nb-panel p-6">
          <p className="nb-kicker">Who It Is For</p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-100">Built for advisor-side operators</h1>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <article className="nb-panel p-5">
            <h2 className="text-lg font-semibold text-slate-100">Reps</h2>
            <p className="mt-2 text-sm text-slate-300">
              Move faster from intake to submission with fewer surprises and cleaner owner handoffs.
            </p>
          </article>
          <article className="nb-panel p-5">
            <h2 className="text-lg font-semibold text-slate-100">Attorneys</h2>
            <p className="mt-2 text-sm text-slate-300">
              Maintain defensible revision and approval records when deal pressure and scrutiny rise.
            </p>
          </article>
          <article className="nb-panel p-5">
            <h2 className="text-lg font-semibold text-slate-100">Collectives</h2>
            <p className="mt-2 text-sm text-slate-300">
              Standardize deal ops across stakeholders while preserving athlete record portability.
            </p>
          </article>
        </section>

        <PrivateBetaLink liveLabel="Request private beta access" className="inline-flex rounded-md bg-blue-500 px-4 py-2 text-sm font-semibold text-white" />
      </main>
    </>
  );
}

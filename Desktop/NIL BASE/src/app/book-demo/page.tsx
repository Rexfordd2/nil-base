import Link from "next/link";

export const metadata = {
  title: "Book Demo | NIL Base",
  description: "Request private beta access for NIL Base.",
};

export default function BookDemoPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
      <section className="nb-panel p-6">
        <p className="nb-kicker">Book Demo</p>
        <h1 className="mt-1 text-3xl font-semibold text-slate-100">Request private beta access</h1>
        <p className="mt-3 text-sm text-slate-300">
          NIL Base is onboarding a focused set of advisor-side teams. Use the private beta signup
          to request access and include your operating context.
        </p>
      </section>

      <section className="nb-panel p-6">
        <h2 className="text-lg font-semibold text-slate-100">What to include</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-300">
          <li>Your role (rep, attorney, collective operator)</li>
          <li>Approximate active deal volume</li>
          <li>Current review and revision bottlenecks</li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/sign-up" className="rounded-md bg-blue-500 px-4 py-2 text-sm font-semibold text-white">
            Join waitlist
          </Link>
          <Link href="/sign-in" className="rounded-md border border-slate-600 px-4 py-2 text-sm text-slate-200">
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}

import Link from "next/link";

export default function BenchmarksPage() {
  return (
    <div className="nb-panel space-y-3 p-6">
      <p className="nb-kicker">Benchmarks / Comps</p>
      <h1 className="text-xl font-semibold text-slate-100">Deferred from launch</h1>
      <p className="max-w-2xl text-sm text-slate-300">
        Comparable intelligence will be released after private beta validation. We are shipping a
        tighter launch around intake, red-flag handling, revision control, and portable records.
      </p>
      <Link
        href="/dashboard/athletes"
        className="inline-flex rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:border-slate-500 hover:text-slate-100"
      >
        Back to athlete records
      </Link>
    </div>
  );
}

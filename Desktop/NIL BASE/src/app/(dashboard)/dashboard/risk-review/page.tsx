import Link from "next/link";

export default function RiskReviewPage() {
  return (
    <div className="nb-panel space-y-3 p-6">
      <p className="nb-kicker">Risk Review</p>
      <h1 className="text-xl font-semibold text-slate-100">Private beta surface</h1>
      <p className="max-w-2xl text-sm text-slate-300">
        The full risk desk is being finalized for pilot teams. For launch, run intake and manage
        live deals from athlete records while we complete the reviewer-first risk workspace.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/dashboard/intake" className="rounded-md border border-slate-600 px-3 py-1.5 text-sm">
          Open intake
        </Link>
        <Link href="/dashboard/athletes" className="rounded-md border border-slate-600 px-3 py-1.5 text-sm">
          Open athlete records
        </Link>
      </div>
    </div>
  );
}

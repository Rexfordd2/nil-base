import Link from "next/link";

export default function ApprovalsPage() {
  return (
    <div className="nb-panel space-y-3 p-6">
      <p className="nb-kicker">Approvals + Audit Trail</p>
      <h1 className="text-xl font-semibold text-slate-100">Private beta surface</h1>
      <p className="max-w-2xl text-sm text-slate-300">
        Expanded approval desk tooling is being finalized for controlled pilots. Current launch
        users still get org-scoped status history, notifications, and audit logging through live
        workflow actions.
      </p>
      <Link href="/dashboard/notifications" className="inline-flex rounded-md border border-slate-600 px-3 py-1.5 text-sm">
        Open activity log
      </Link>
    </div>
  );
}

"use client";
export default function ErrorView({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="space-y-4 rounded-xl border border-slate-600 p-6 text-base">
      <h2 className="text-xl font-semibold">Alumni Network is unavailable</h2>
      <p>
        Check your organization access, then try again. This private pilot requires an active
        account and an enabled organization.
      </p>
      <button onClick={reset} className="rounded-lg bg-teal-300 px-4 py-2 text-slate-950">
        Try again
      </button>
    </div>
  );
}

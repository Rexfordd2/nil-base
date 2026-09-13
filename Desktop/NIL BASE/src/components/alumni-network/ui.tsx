import Link from "next/link";
import type { ReactNode } from "react";
import { STATUS_LABELS, type NetworkStatus } from "@/modules/alumni-network/catalog";

export const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-base text-slate-100 focus:border-teal-300 focus:outline-none focus:ring-2 focus:ring-teal-300/30";
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block text-sm font-medium text-slate-200">
      {label}
      {children}
      {hint ? <span className="mt-1 block text-sm font-normal text-slate-400">{hint}</span> : null}
    </label>
  );
}
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-700 bg-slate-900/70 p-5">
      <h2 className="mb-4 text-lg font-semibold text-slate-100">{title}</h2>
      {children}
    </section>
  );
}
export function NetworkNav({ canManage = false }: { canManage?: boolean }) {
  return (
    <nav aria-label="Alumni Network" className="flex flex-wrap gap-2 text-sm">
      {[
        ["Overview", "/dashboard/alumni-network/overview"],
        ["Opportunities", "/dashboard/alumni-network"],
        ["Programs & supporters", "/dashboard/alumni-network/directory"],
        ...(canManage ? [["Add opportunity", "/dashboard/alumni-network/new"]] : []),
      ].map(([label, href]) => (
        <Link
          key={href}
          href={href ?? "/dashboard/alumni-network"}
          className="rounded-lg border border-slate-600 px-3 py-2 text-slate-200 hover:border-teal-300 hover:text-teal-100"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
export function Status({ value }: { value: string }) {
  return (
    <span
      className={
        "inline-flex rounded-full border px-3 py-1 text-sm " +
        (value === "READY"
          ? "border-teal-400/60 bg-teal-950 text-teal-100"
          : "border-slate-600 bg-slate-800 text-slate-200")
      }
    >
      {STATUS_LABELS[value as NetworkStatus] ?? value}
    </span>
  );
}
export function formatMoney(cents: number | null): string {
  return cents === null
    ? "Not specified"
    : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

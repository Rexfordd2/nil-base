import Link from "next/link";

export default function EvidencePacketPage() {
  return (
    <div className="nb-panel space-y-3 p-6">
      <p className="nb-kicker">Evidence Packet</p>
      <h1 className="text-xl font-semibold text-slate-100">Private beta surface</h1>
      <p className="max-w-2xl text-sm text-slate-300">
        Packet assembly and export workflows are in active pilot hardening. Launch users should
        continue capturing source documents and revision context directly inside live deal records.
      </p>
      <Link href="/dashboard/athletes" className="inline-flex rounded-md border border-slate-600 px-3 py-1.5 text-sm">
        Go to live deals
      </Link>
    </div>
  );
}

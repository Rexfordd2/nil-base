import type { ReactNode } from "react";
import { requireActiveOrganization } from "@/modules/orgs";
import { requireNetworkAccess, canUseNetwork } from "@/modules/alumni-network/access";
import { NetworkNav } from "@/components/alumni-network/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Alumni Network | NIL Base" };
export default async function AlumniNetworkLayout({ children }: { children: ReactNode }) {
  const { orgId } = await requireActiveOrganization();
  const ctx = await requireNetworkAccess(orgId, "read");
  return (
    <div className="mx-auto max-w-6xl space-y-6 text-base">
      <header className="space-y-4 border-b border-slate-700 pb-5">
        <div>
          <p className="text-sm font-medium uppercase tracking-wider text-teal-300">
            Alumni Network
          </p>
          <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Put your network to work.</h1>
          <p className="mt-2 max-w-3xl text-slate-300">
            Coordinate career opportunities, program support, and athlete partnerships.
          </p>
        </div>
        <NetworkNav canManage={canUseNetwork(ctx.role, "manage")} />
      </header>
      {children}
    </div>
  );
}

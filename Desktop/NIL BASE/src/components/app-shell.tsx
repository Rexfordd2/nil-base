/**
 * AppShell — top-level layout wrapper for authenticated dashboard views.
 *
 * Owns:
 * - Primary navigation chrome
 * - Current org display
 * - Org switcher link (routes to /select-organization)
 * - Invite teammate link (routes to /dashboard/invite — wired in orgs domain)
 * - Notification count badge (async, non-blocking via Suspense)
 *
 * Does NOT own auth logic. Auth + org guards are applied in the dashboard layout.
 */
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import type { ActiveOrgContext } from "@/modules/orgs";
import { UserButton } from "@clerk/nextjs";
import { getCurrentUser } from "@/lib/auth";
import { NotificationCount } from "./notification-count";
import { OperatorSidebar } from "./operator-sidebar";

interface AppShellProps {
  children: ReactNode;
  orgCtx: ActiveOrgContext;
}

const orgTypeLabel: Record<string, string> = {
  COLLECTIVE: "Collective",
  AGENCY: "Agency",
  LAW_FIRM: "Law Firm",
  OPERATOR: "Operator",
};

export async function AppShell({ children, orgCtx }: AppShellProps) {
  const currentUser = await getCurrentUser();

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950 px-6 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <Link
              href="/dashboard/athletes"
              className="shrink-0 text-sm font-semibold uppercase tracking-[0.14em] text-slate-100 transition-colors hover:text-slate-300"
            >
              NIL Base
            </Link>
            <div className="hidden h-5 w-px bg-slate-800 sm:block" />
            <div className="hidden min-w-0 sm:flex sm:flex-col">
              <span className="truncate text-xs font-semibold uppercase tracking-[0.12em] text-slate-200">
                {orgCtx.orgName}
              </span>
              <span className="truncate font-mono text-[11px] tracking-wide text-slate-400">
                {orgTypeLabel[orgCtx.orgType] ?? orgCtx.orgType} /{" "}
                {orgCtx.role}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {currentUser && (
              <Link
                href="/dashboard/notifications"
                className="inline-flex items-center rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100"
                aria-label="Notifications"
              >
                Activity Log
                <Suspense fallback={null}>
                  <NotificationCount
                    orgId={orgCtx.orgId}
                    userId={currentUser.userId}
                  />
                </Suspense>
              </Link>
            )}
            <Link
              href="/select-organization"
              className="hidden text-xs text-slate-400 transition-colors hover:text-slate-100 sm:inline"
            >
              Switch org
            </Link>
            <UserButton afterSignOutUrl="/sign-in" />
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <OperatorSidebar />
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}

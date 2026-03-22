/**
 * AppShell — top-level layout wrapper for authenticated dashboard views.
 *
 * Owns:
 * - Primary navigation chrome
 * - Current org display
 * - Org switcher link (routes to /select-organization)
 * - Invite teammate link (routes to /dashboard/invite — wired in orgs domain)
 *
 * Does NOT own auth logic. Auth + org guards are applied in the dashboard layout.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { ActiveOrgContext } from "@/modules/orgs";
import { UserButton } from "@clerk/nextjs";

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

export function AppShell({ children, orgCtx }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <header className="border-b bg-white px-6 py-3">
        <div className="flex items-center justify-between">
          {/* Brand + org context */}
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="text-sm font-semibold tracking-tight text-gray-900 hover:text-gray-600"
            >
              NIL Base
            </Link>
            <div className="hidden h-4 w-px bg-gray-200 sm:block" />
            <div className="hidden sm:flex sm:flex-col">
              <span className="text-xs font-medium text-gray-900 leading-tight">
                {orgCtx.orgName}
              </span>
              <span className="text-xs text-gray-500 leading-tight">
                {orgTypeLabel[orgCtx.orgType] ?? orgCtx.orgType} ·{" "}
                {orgCtx.role}
              </span>
            </div>
          </div>

          {/* Right-side actions */}
          <div className="flex items-center gap-4">
            <Link
              href="/select-organization"
              className="text-xs text-gray-500 hover:text-gray-900"
            >
              Switch org
            </Link>
            <UserButton afterSignOutUrl="/sign-in" />
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Sidebar */}
        <nav
          className="hidden w-52 flex-col border-r bg-white px-4 py-6 sm:flex"
          aria-label="Main navigation"
        >
          <NavItem href="/dashboard" label="Overview" />
          <NavItem href="/dashboard/athletes" label="Athletes" />
          <NavItem href="/dashboard/invite" label="Invite teammate" />
          <div className="mt-4 border-t pt-4">
            <p className="mb-2 px-2 text-xs font-medium uppercase tracking-wide text-gray-400">
              Coming soon
            </p>
            <NavItem href="/deals" label="Deals" disabled />
            <NavItem href="/documents" label="Documents" disabled />
            <NavItem href="/audit" label="Audit log" disabled />
          </div>
        </nav>

        {/* Page content */}
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}

function NavItem({
  href,
  label,
  disabled = false,
}: {
  href: string;
  label: string;
  disabled?: boolean;
}) {
  if (disabled) {
    return (
      <span className="mb-1 block cursor-not-allowed rounded px-2 py-1.5 text-sm text-gray-400">
        {label}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className="mb-1 block rounded px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-100 hover:text-gray-900"
    >
      {label}
    </Link>
  );
}

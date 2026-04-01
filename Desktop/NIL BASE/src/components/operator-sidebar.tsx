"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const primaryNav = [
  { label: "Athlete Records", href: "/dashboard/athletes" },
  { label: "Intake", href: "/dashboard/intake" },
  { label: "Activity Log", href: "/dashboard/notifications" },
] as const;

const adminNav = [
  { label: "Invite teammate", href: "/dashboard/invite" },
  { label: "Switch organization", href: "/select-organization" },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function OperatorSidebar() {
  const pathname = usePathname();

  return (
    <nav
      className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-950/95 px-4 py-5 sm:flex sm:flex-col"
      aria-label="Main navigation"
    >
      <div className="nb-panel-muted px-3 py-3">
        <p className="nb-kicker">Clearance Desk</p>
        <p className="mt-1 text-xs text-slate-400">
          From chaos to cleared.
        </p>
      </div>

      <div className="mt-4 space-y-1">
        {primaryNav.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={`${item.label}-${item.href}`}
              href={item.href}
              className={`block rounded-md px-2.5 py-2 text-sm transition-all duration-150 ${
                active
                  ? "border border-slate-600 bg-slate-900 text-slate-100 shadow-sm"
                  : "text-slate-300 hover:bg-slate-900/70 hover:text-slate-100"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      <div className="mt-6 border-t border-slate-800 pt-4">
        <p className="nb-kicker px-2">Org Controls</p>
        <div className="mt-2 space-y-1">
          {adminNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-md px-2.5 py-2 text-sm text-slate-400 hover:bg-slate-900/70 hover:text-slate-200"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}

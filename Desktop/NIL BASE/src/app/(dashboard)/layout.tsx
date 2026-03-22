/**
 * Dashboard layout — enforces active org membership on every render.
 *
 * If the user has no active org (or membership was revoked), they are routed
 * back to the org-selection flow rather than seeing a broken dashboard.
 * This check runs on every navigation, not just on initial load.
 */
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { requireActiveOrganization } from "@/modules/orgs";
import { ForbiddenError, UnauthenticatedError } from "@/lib/errors";
import { AppShell } from "@/components/app-shell";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  let orgCtx;
  try {
    orgCtx = await requireActiveOrganization();
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      redirect("/sign-in");
    }
    if (err instanceof ForbiddenError) {
      redirect("/select-organization");
    }
    // Unexpected error — re-throw so Next.js error boundary handles it.
    throw err;
  }

  return <AppShell orgCtx={orgCtx}>{children}</AppShell>;
}

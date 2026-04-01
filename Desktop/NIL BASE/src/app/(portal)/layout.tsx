/**
 * Portal layout — enforces athlete portal authentication on every render.
 *
 * Athlete portal users access this route group via /portal/*.
 * They see a narrow, task-focused UI with no operator controls.
 * If the user is not linked to any athlete record in the active org, they
 * are redirected to sign-in.
 */
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import { UnauthenticatedError } from "@/lib/errors";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  let user;
  try {
    user = await getCurrentUser();
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      redirect("/sign-in");
    }
    throw err;
  }

  if (!user) {
    redirect("/sign-in");
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="text-sm font-semibold text-gray-900">NIL Base · Athlete Task Portal</span>
          <span className="text-xs text-gray-500">{user.email}</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
    </div>
  );
}

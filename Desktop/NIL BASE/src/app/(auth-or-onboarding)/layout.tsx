/**
 * Layout for auth/onboarding pages.
 *
 * Requires an active Clerk session (middleware enforces this).
 * Does NOT require an org membership — these pages are the path to get one.
 */
import type { ReactNode } from "react";

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <header className="border-b bg-white px-6 py-4">
        <span className="text-base font-semibold tracking-tight text-gray-900">
          NIL Base
        </span>
      </header>
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

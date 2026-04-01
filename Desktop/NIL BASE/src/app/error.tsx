"use client";
/**
 * Next.js App Router error boundary — catches unhandled errors in the route subtree.
 * Displayed instead of a blank white screen when a Server Component or page throws.
 *
 * https://nextjs.org/docs/app/api-reference/file-conventions/error
 */
import { useEffect } from "react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log to console so Railway captures it in the process stream.
    console.error("[error-boundary]", {
      message: error.message,
      digest: error.digest,
    });
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-sm font-medium text-destructive">Something went wrong.</p>
      {error.digest && (
        <p className="text-xs text-muted-foreground">Error ID: {error.digest}</p>
      )}
      <button
        onClick={reset}
        className="rounded-md border px-4 py-2 text-sm hover:bg-muted"
      >
        Try again
      </button>
    </div>
  );
}

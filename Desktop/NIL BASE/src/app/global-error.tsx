"use client";
/**
 * Next.js global error boundary — catches errors in the root layout itself.
 * Must include its own <html> and <body> because the root layout is broken.
 *
 * https://nextjs.org/docs/app/api-reference/file-conventions/global-error
 */
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[global-error-boundary]", {
      message: error.message,
      digest: error.digest,
    });
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          display: "flex",
          minHeight: "100vh",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
          padding: "2rem",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <p style={{ fontSize: "0.875rem", color: "#dc2626" }}>
          A critical error occurred. Please refresh the page.
        </p>
        {error.digest && (
          <p style={{ fontSize: "0.75rem", color: "#6b7280" }}>
            Error ID: {error.digest}
          </p>
        )}
        <button
          onClick={reset}
          style={{
            borderRadius: "0.375rem",
            border: "1px solid #d1d5db",
            padding: "0.5rem 1rem",
            fontSize: "0.875rem",
            cursor: "pointer",
          }}
        >
          Reload
        </button>
      </body>
    </html>
  );
}

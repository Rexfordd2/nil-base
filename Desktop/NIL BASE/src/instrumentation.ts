/**
 * Next.js instrumentation hook — runs once on web server startup before
 * any requests are served.
 *
 * Validates required environment variables at runtime and aborts the
 * process in production if any are missing. This is the runtime complement
 * to the build-time validation in next.config.ts / src/lib/env.ts.
 *
 * See: https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */
export async function register() {
  // Only run env validation in the Node.js runtime (not in the Edge runtime).
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateDeploymentReadiness } = await import("@/lib/env-check");

    const result = validateDeploymentReadiness();

    for (const warning of result.warnings) {
      console.warn("[startup]", warning);
    }

    if (!result.passed) {
      console.error(
        "[startup] Deployment readiness check FAILED. Missing:",
        result.missing,
      );
      if (process.env.NODE_ENV === "production") {
        // Abort the process so Railway marks the deploy as failed rather
        // than silently serving a misconfigured instance.
        process.exit(1);
      }
    } else {
      console.log("[startup] Deployment readiness check passed.");
    }
  }
}

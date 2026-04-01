/**
 * Deployment environment validation.
 *
 * Provides explicit, callable validation functions for deployment readiness
 * checks. These can be invoked from runbook scripts, startup hooks, or CI.
 *
 * Rules:
 * - Fail closed: any missing critical variable returns a failed result.
 * - Never throws — returns a structured result so callers can decide whether
 *   to abort or log.
 * - Separate concerns: auth, DB, storage, webhook, worker, and AI path groups.
 *
 * Startup integration:
 * - Web server: call validateDeploymentReadiness() at startup; abort if not passed.
 * - Worker process: call validateWorkerEnvironment() at startup; abort if not passed.
 */

export interface EnvCheckResult {
  passed: boolean;
  missing: string[];
  warnings: string[];
}

interface GroupResult {
  group: string;
  missing: string[];
}

function checkGroup(group: string, keys: string[]): GroupResult {
  const missing = keys.filter((k) => {
    const val = process.env[k];
    return !val || val.trim() === "";
  });
  return { group, missing };
}

/**
 * Validates that all required environment variable groups are present.
 *
 * Returns a structured result — callers decide how to handle failures.
 * In production, a missing critical variable should abort startup.
 */
export function validateRequiredEnvironment(): EnvCheckResult {
  const groups: GroupResult[] = [
    checkGroup("auth", [
      "CLERK_SECRET_KEY",
      "CLERK_WEBHOOK_SECRET",
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    ]),
    checkGroup("database", ["DATABASE_URL"]),
    checkGroup("storage", [
      "S3_BUCKET",
      "S3_REGION",
      "AWS_ACCESS_KEY_ID",
      "AWS_SECRET_ACCESS_KEY",
    ]),
  ];

  const optionalGroups: GroupResult[] = [
    checkGroup("storage-endpoint", ["S3_ENDPOINT"]),
  ];

  const allMissing = groups.flatMap((g) => g.missing.map((k) => `[${g.group}] ${k}`));
  const warnings = optionalGroups.flatMap((g) =>
    g.missing.map((k) => `[optional/${g.group}] ${k} not set — default will be used`),
  );

  return {
    passed: allMissing.length === 0,
    missing: allMissing,
    warnings,
  };
}

/**
 * Full deployment readiness gate.
 *
 * Checks env vars plus high-level structural invariants:
 * - NODE_ENV is set to "production" in prod deployments
 * - SKIP_ENV_VALIDATION is not set in production (would disable fail-close)
 *
 * Returns a structured result. In CI/CD pipelines, a non-passing result
 * should block the deployment.
 */
export function validateDeploymentReadiness(): EnvCheckResult {
  const envResult = validateRequiredEnvironment();
  const missing = [...envResult.missing];
  const warnings = [...envResult.warnings];

  const nodeEnv = process.env["NODE_ENV"];
  const skipValidation = process.env["SKIP_ENV_VALIDATION"];

  if (nodeEnv === "production" && skipValidation === "1") {
    missing.push(
      "[security] SKIP_ENV_VALIDATION=1 is set in production — this disables fail-close env validation",
    );
  }

  if (!nodeEnv) {
    warnings.push("[runtime] NODE_ENV is not set — defaulting to development");
  }

  return {
    passed: missing.length === 0,
    missing,
    warnings,
  };
}

/**
 * Worker-specific environment validation.
 *
 * The pg-boss worker process uses the same required env groups as the web
 * process. AI provider keys are advisory for now: missing keys warn, but do
 * not fail startup.
 */
export function validateWorkerEnvironment(): EnvCheckResult {
  const webResult = validateRequiredEnvironment();
  const missing = [...webResult.missing];
  const warnings = [...webResult.warnings];

  const nodeEnv = process.env["NODE_ENV"];
  const skipValidation = process.env["SKIP_ENV_VALIDATION"];

  if (nodeEnv === "production" && skipValidation === "1") {
    missing.push(
      "[security] SKIP_ENV_VALIDATION=1 is set in production worker — this disables fail-close env validation",
    );
  }

  // Workers require an AI provider key; without it, AI extraction jobs will fail immediately.
  const aiProviderKey = process.env["OPENAI_API_KEY"] ?? process.env["ANTHROPIC_API_KEY"];
  if (!aiProviderKey) {
    warnings.push(
      "[ai] No AI provider key found (OPENAI_API_KEY or ANTHROPIC_API_KEY) — AI extraction jobs will fail",
    );
  }

  return {
    passed: missing.length === 0,
    missing,
    warnings,
  };
}

/**
 * Asserts that the deployment is ready. Intended for startup hooks.
 * Throws an Error with a detailed message if validation fails.
 *
 * Usage:
 *   import { assertDeploymentReady } from "@/lib/env-check";
 *   assertDeploymentReady(); // throws if env is misconfigured
 */
export function assertDeploymentReady(): void {
  const result = validateDeploymentReadiness();
  if (!result.passed) {
    throw new Error(
      `[env-check] Deployment readiness check failed.\nMissing: ${result.missing.join(", ")}\nWarnings: ${result.warnings.join(", ")}`,
    );
  }
  if (result.warnings.length > 0) {
    // Warnings are non-fatal but should appear in logs.
    console.warn("[env-check] Warnings:", result.warnings.join(", "));
  }
}

/**
 * Asserts that the worker environment is ready. Intended for worker startup.
 * Throws an Error with a detailed message if validation fails.
 */
export function assertWorkerReady(): void {
  const result = validateWorkerEnvironment();
  if (!result.passed) {
    throw new Error(
      `[env-check] Worker environment check failed.\nMissing: ${result.missing.join(", ")}\nWarnings: ${result.warnings.join(", ")}`,
    );
  }
  if (result.warnings.length > 0) {
    console.warn("[env-check] Worker warnings:", result.warnings.join(", "));
  }
}

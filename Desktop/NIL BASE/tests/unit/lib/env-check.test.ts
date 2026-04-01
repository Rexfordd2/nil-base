/**
 * Unit tests: env-check deployment readiness validation.
 *
 * Verifies:
 * - validateRequiredEnvironment passes when all critical vars are set.
 * - validateRequiredEnvironment fails-closed when any critical var is missing.
 * - validateDeploymentReadiness adds a security failure when SKIP_ENV_VALIDATION=1
 *   in production.
 * - Empty-string vars are treated as missing.
 */
import { describe, it, expect, afterEach } from "vitest";
import {
  validateRequiredEnvironment,
  validateDeploymentReadiness,
  validateWorkerEnvironment,
  assertDeploymentReady,
  assertWorkerReady,
} from "@/lib/env-check";

// Save original env so we can restore it after each test.
const ORIGINAL_ENV = { ...process.env };

// Helper: set/delete process.env keys without TypeScript readonly complaints.
const env = process.env as Record<string, string | undefined>;

afterEach(() => {
  // Restore env vars to original state.
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL_ENV);
});

function setRequiredVars() {
  process.env["CLERK_SECRET_KEY"] = "sk_test_abc";
  process.env["CLERK_WEBHOOK_SECRET"] = "whsec_abc";
  process.env["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"] = "pk_test_abc";
  process.env["DATABASE_URL"] = "postgresql://localhost/test";
  process.env["S3_BUCKET"] = "my-bucket";
  process.env["S3_REGION"] = "us-east-1";
  process.env["AWS_ACCESS_KEY_ID"] = "AKIAIOSFODNN7EXAMPLE";
  process.env["AWS_SECRET_ACCESS_KEY"] = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
}

// ─────────────────────────────────────────────────────────────────────────────
describe("validateRequiredEnvironment", () => {
  it("passes when all required env vars are present", () => {
    setRequiredVars();

    const result = validateRequiredEnvironment();

    expect(result.passed).toBe(true);
    expect(result.missing).toHaveLength(0);
  });

  it("fails when DATABASE_URL is missing", () => {
    setRequiredVars();
    delete process.env["DATABASE_URL"];

    const result = validateRequiredEnvironment();

    expect(result.passed).toBe(false);
    expect(result.missing.some((m) => m.includes("DATABASE_URL"))).toBe(true);
  });

  it("fails when CLERK_SECRET_KEY is missing", () => {
    setRequiredVars();
    delete process.env["CLERK_SECRET_KEY"];

    const result = validateRequiredEnvironment();

    expect(result.passed).toBe(false);
    expect(result.missing.some((m) => m.includes("CLERK_SECRET_KEY"))).toBe(true);
  });

  it("fails when S3_BUCKET is missing", () => {
    setRequiredVars();
    delete process.env["S3_BUCKET"];

    const result = validateRequiredEnvironment();

    expect(result.passed).toBe(false);
    expect(result.missing.some((m) => m.includes("S3_BUCKET"))).toBe(true);
  });

  it("treats empty-string values as missing", () => {
    setRequiredVars();
    process.env["DATABASE_URL"] = "";

    const result = validateRequiredEnvironment();

    expect(result.passed).toBe(false);
    expect(result.missing.some((m) => m.includes("DATABASE_URL"))).toBe(true);
  });

  it("reports all missing vars in a single result", () => {
    setRequiredVars();
    delete process.env["DATABASE_URL"];
    delete process.env["S3_BUCKET"];
    delete process.env["CLERK_SECRET_KEY"];

    const result = validateRequiredEnvironment();

    expect(result.passed).toBe(false);
    expect(result.missing.length).toBeGreaterThanOrEqual(3);
  });

  it("includes S3_ENDPOINT absence as a warning, not a failure", () => {
    setRequiredVars();
    delete process.env["S3_ENDPOINT"];

    const result = validateRequiredEnvironment();

    expect(result.passed).toBe(true);
    expect(result.warnings.some((w) => w.includes("S3_ENDPOINT"))).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("validateDeploymentReadiness", () => {
  it("passes when all required vars are set and NODE_ENV is production", () => {
    setRequiredVars();
    env["NODE_ENV"] = "production";

    const result = validateDeploymentReadiness();

    expect(result.passed).toBe(true);
    expect(result.missing).toHaveLength(0);
  });

  it("adds a security failure when SKIP_ENV_VALIDATION=1 in production", () => {
    setRequiredVars();
    env["NODE_ENV"] = "production";
    env["SKIP_ENV_VALIDATION"] = "1";

    const result = validateDeploymentReadiness();

    expect(result.passed).toBe(false);
    expect(result.missing.some((m) => m.includes("SKIP_ENV_VALIDATION"))).toBe(true);
  });

  it("does not fail on SKIP_ENV_VALIDATION=1 in non-production", () => {
    setRequiredVars();
    env["NODE_ENV"] = "development";
    env["SKIP_ENV_VALIDATION"] = "1";

    const result = validateDeploymentReadiness();

    expect(result.missing.some((m) => m.includes("SKIP_ENV_VALIDATION"))).toBe(false);
  });

  it("includes a warning when NODE_ENV is not set", () => {
    setRequiredVars();
    delete env["NODE_ENV"];

    const result = validateDeploymentReadiness();

    expect(result.warnings.some((w) => w.includes("NODE_ENV"))).toBe(true);
  });

  it("includes env var failures from validateRequiredEnvironment", () => {
    setRequiredVars();
    delete process.env["DATABASE_URL"];

    const result = validateDeploymentReadiness();

    expect(result.passed).toBe(false);
    expect(result.missing.some((m) => m.includes("DATABASE_URL"))).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("validateWorkerEnvironment", () => {
  it("passes with all required vars and an AI key", () => {
    setRequiredVars();
    env["OPENAI_API_KEY"] = "sk-test";

    const result = validateWorkerEnvironment();

    expect(result.passed).toBe(true);
    expect(result.missing).toHaveLength(0);
  });

  it("warns when no AI provider key is set", () => {
    setRequiredVars();
    delete env["OPENAI_API_KEY"];
    delete env["ANTHROPIC_API_KEY"];

    const result = validateWorkerEnvironment();

    expect(result.passed).toBe(true);
    expect(result.warnings.some((w) => w.toLowerCase().includes("ai"))).toBe(true);
  });

  it("fails when DATABASE_URL is missing", () => {
    setRequiredVars();
    delete process.env["DATABASE_URL"];

    const result = validateWorkerEnvironment();

    expect(result.passed).toBe(false);
    expect(result.missing.some((m) => m.includes("DATABASE_URL"))).toBe(true);
  });

  it("adds a security failure when SKIP_ENV_VALIDATION=1 in production", () => {
    setRequiredVars();
    env["NODE_ENV"] = "production";
    env["SKIP_ENV_VALIDATION"] = "1";

    const result = validateWorkerEnvironment();

    expect(result.passed).toBe(false);
    expect(result.missing.some((m) => m.includes("SKIP_ENV_VALIDATION"))).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("assertDeploymentReady", () => {
  it("does not throw when all required vars are set", () => {
    setRequiredVars();
    env["NODE_ENV"] = "production";

    expect(() => assertDeploymentReady()).not.toThrow();
  });

  it("throws when required vars are missing", () => {
    setRequiredVars();
    delete process.env["DATABASE_URL"];

    expect(() => assertDeploymentReady()).toThrow(/DATABASE_URL/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("assertWorkerReady", () => {
  it("does not throw when all required vars are set", () => {
    setRequiredVars();

    expect(() => assertWorkerReady()).not.toThrow();
  });

  it("throws when DATABASE_URL is missing", () => {
    setRequiredVars();
    delete process.env["DATABASE_URL"];

    expect(() => assertWorkerReady()).toThrow(/DATABASE_URL/);
  });
});

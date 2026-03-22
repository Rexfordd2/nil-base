/**
 * Environment variable validation.
 *
 * Uses @t3-oss/env-nextjs to:
 * - Validate all required environment variables at startup.
 * - Expose only NEXT_PUBLIC_ variables to the client bundle.
 * - Throw at build time if a required variable is missing.
 *
 * Rules:
 * - Server-only secrets (CLERK_SECRET_KEY, S3, DB) go in `server`.
 * - Client-safe variables go in `client` and must start with NEXT_PUBLIC_.
 * - Never add AI API keys here — they belong only in the worker process.
 */
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().url(),
    CLERK_SECRET_KEY: z.string().min(1),
    CLERK_WEBHOOK_SECRET: z.string().min(1),
    S3_BUCKET: z.string().min(1),
    S3_REGION: z.string().min(1),
    S3_ENDPOINT: z.string().url().optional(),
    AWS_ACCESS_KEY_ID: z.string().min(1),
    AWS_SECRET_ACCESS_KEY: z.string().min(1),
  },
  client: {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1),
  },
  runtimeEnv: {
    NODE_ENV: process.env["NODE_ENV"],
    DATABASE_URL: process.env["DATABASE_URL"],
    CLERK_SECRET_KEY: process.env["CLERK_SECRET_KEY"],
    CLERK_WEBHOOK_SECRET: process.env["CLERK_WEBHOOK_SECRET"],
    S3_BUCKET: process.env["S3_BUCKET"],
    S3_REGION: process.env["S3_REGION"],
    S3_ENDPOINT: process.env["S3_ENDPOINT"],
    AWS_ACCESS_KEY_ID: process.env["AWS_ACCESS_KEY_ID"],
    AWS_SECRET_ACCESS_KEY: process.env["AWS_SECRET_ACCESS_KEY"],
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"],
  },
  skipValidation: process.env["SKIP_ENV_VALIDATION"] === "1",
  emptyStringAsUndefined: true,
});

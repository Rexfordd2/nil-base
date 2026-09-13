import { defineConfig } from "vitest/config";
import { resolve } from "path";

// Only a purpose-built local test database is accepted. Never fall back to an
// application DATABASE_URL from .env.local / the operator environment.
const url = new URL(process.env["ALUMNI_TEST_DATABASE_URL"] ?? "postgresql://invalid/disabled");
if (
  process.env["ALUMNI_DATABASE_TEST"] !== "1" ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  !["postgres:", "postgresql:"].includes(url.protocol) ||
  url.pathname !== "/alumni_network_test"
) {
  throw new Error(
    "Database tests require ALUMNI_DATABASE_TEST=1 and a local ALUMNI_TEST_DATABASE_URL ending in /alumni_network_test.",
  );
}
process.env["DATABASE_URL"] = url.toString();
process.env["SKIP_ENV_VALIDATION"] = process.env["SKIP_ENV_VALIDATION"] ?? "1";

export default defineConfig({
  test: {
    environment: "node",
    pool: "forks",
    globalSetup: "./src/test/global-setup.ts",
    include: ["tests/database/**/*.test.ts"],
    exclude: ["node_modules", ".next", "tests/e2e"],
    globals: false,
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
  },
  resolve: {
    alias: {
      "@/app": resolve(__dirname, "./src/app"),
      "@/components": resolve(__dirname, "./src/components"),
      "@/lib": resolve(__dirname, "./src/lib"),
      "@/modules": resolve(__dirname, "./src/modules"),
      "@/generated": resolve(__dirname, "./src/generated"),
      "@/test": resolve(__dirname, "./src/test"),
      "@/worker": resolve(__dirname, "./worker"),
    },
  },
});

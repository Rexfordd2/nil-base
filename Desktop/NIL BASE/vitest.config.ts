import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  test: {
    environment: "node",
    // forks pool avoids tinypool thread teardown crashes on Node ≥ 22.
    // globalSetup handles residual kill EPERM errors on Windows (see src/test/global-setup.ts).
    pool: "forks",
    globalSetup: "./src/test/global-setup.ts",
    include: [
      "src/**/*.test.ts",
      "tests/unit/**/*.test.ts",
      "tests/integration/**/*.test.ts",
    ],
    exclude: ["node_modules", ".next", "tests/e2e"],
    globals: false,
    coverage: {
      provider: "v8",
      include: ["src/modules/**", "src/lib/**", "worker/**"],
      exclude: ["src/generated/**", "src/**/*.test.ts"],
    },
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
  esbuild: {
    jsx: "automatic",
  },
});

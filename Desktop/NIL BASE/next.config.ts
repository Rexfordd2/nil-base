import type { NextConfig } from "next";
import path from "node:path";
// Trigger @t3-oss/env-nextjs schema validation at build time.
// If any required variable is absent the build aborts here.
import "./src/lib/env";

const nextConfig: NextConfig = {
  // Dist dir is set by build/start scripts for lock-safe reproducible builds.
  distDir: process.env["NEXT_BUILD_DIR"] ?? ".next-build",
  // Keep tracing scoped to this app directory when multiple lockfiles exist.
  outputFileTracingRoot: path.resolve(__dirname),
  // allowedOrigins is intentionally omitted: Next.js enforces same-origin
  // by default for server actions, which is correct for production.
  // A hardcoded "localhost:3000" would break all production server action calls.
};

export default nextConfig;

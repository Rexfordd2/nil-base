import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Import env validation at build time so missing variables fail fast.
  // The actual env module is loaded in src/lib/env.ts.
  experimental: {
    // Required for server actions
    serverActions: {
      allowedOrigins: ["localhost:3000"],
    },
  },
};

export default nextConfig;

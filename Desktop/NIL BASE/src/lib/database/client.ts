/**
 * Prisma client singleton — one instance shared across the entire process.
 *
 * In development, Next.js hot-reload creates new module instances on each
 * change. Storing the client on the global object prevents exhausting
 * database connection pools during development.
 *
 * In production, the module is loaded once and this guard is a no-op.
 */
import { PrismaClient } from "@/generated/prisma";

function makePrismaClient() {
  return new PrismaClient({
    log:
      process.env["NODE_ENV"] === "development"
        ? ["query", "warn", "error"]
        : ["warn", "error"],
  });
}

declare global {
  var __prisma: PrismaClient | undefined;
}

export const db: PrismaClient =
  globalThis.__prisma ?? makePrismaClient();

if (process.env["NODE_ENV"] !== "production") {
  globalThis.__prisma = db;
}

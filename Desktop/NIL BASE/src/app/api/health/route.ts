/**
 * Health check endpoint — /api/health
 *
 * Used by Railway (and the deployment runbook) to confirm the web process
 * is reachable and the database is contactable after deploy.
 *
 * Returns:
 *   200 { status: "ok",      db: "up"          } — process and DB healthy
 *   503 { status: "degraded", db: "unreachable" } — process up but DB down
 *
 * Railway health probes use this to distinguish "process crashed" from
 * "process running but database unavailable."
 */
import { NextResponse } from "next/server";
import { db } from "@/lib/database";

export async function GET() {
  const timestamp = new Date().toISOString();

  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "ok", db: "up", timestamp },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", db: "unreachable", timestamp },
      { status: 503 },
    );
  }
}

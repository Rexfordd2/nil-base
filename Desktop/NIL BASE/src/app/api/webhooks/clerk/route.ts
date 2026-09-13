import { NextResponse } from "next/server";
import { Webhook } from "svix";
import { z } from "zod";
import { env } from "@/lib/env";
import { isDemoModeEnabled } from "@/lib/demo-mode";
import { logger } from "@/lib/observability";
import { acceptVerifiedClerkWebhook, CLERK_EVENTS } from "@/modules/clerk-webhooks";

/**
 * Clerk webhook verification relies on svix which expects a Node.js runtime.
 * Explicitly pinning this avoids accidental Edge deployment on Vercel.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WEBHOOK_SECRET = env.CLERK_WEBHOOK_SECRET;

const clerkEventEnvelopeSchema = z.object({
  type: z.enum(CLERK_EVENTS).or(z.string()),
  data: z.unknown(),
});

export async function POST(req: Request) {
  if (isDemoModeEnabled()) {
    return NextResponse.json(
      { ok: true, mode: "demo", message: "Clerk webhook is disabled in demo mode." },
      { status: 200 },
    );
  }

  if (!WEBHOOK_SECRET) {
    logger.error("clerk.webhook.misconfigured_secret");
    return NextResponse.json(
      { error: "Webhook secret not configured" },
      { status: 500 },
    );
  }

  const svixId = req.headers.get("svix-id");
  const svixTimestamp = req.headers.get("svix-timestamp");
  const svixSignature = req.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    logger.warn("clerk.webhook.missing_signature_headers");
    return NextResponse.json({ error: "Missing signature headers" }, { status: 400 });
  }

  let body: string;
  try {
    body = await req.text();
  } catch {
    logger.warn("clerk.webhook.unreadable_request_body", { svixId });
    return NextResponse.json({ error: "Could not read request body" }, { status: 400 });
  }

  const wh = new Webhook(WEBHOOK_SECRET);
  let verified: unknown;

  try {
    verified = wh.verify(body, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
  } catch (err) {
    logger.warn("clerk.webhook.invalid_signature", {
      svixId,
      error: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const eventResult = clerkEventEnvelopeSchema.safeParse(verified);
  if (!eventResult.success) {
    logger.warn("clerk.webhook.invalid_payload_shape", {
      svixId,
      issues: eventResult.error.issues.map((issue) => issue.message),
    });
    return NextResponse.json({ error: "Invalid payload shape" }, { status: 400 });
  }

  const accepted = await acceptVerifiedClerkWebhook({
    svixId,
    svixTimestamp,
    event: {
      type: eventResult.data.type,
      data: eventResult.data.data ?? null,
    },
  });

  if (!accepted.ok) {
    return NextResponse.json(
      { error: "Webhook handling failed", outcome: accepted.outcome },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, outcome: accepted.outcome }, { status: 200 });
}

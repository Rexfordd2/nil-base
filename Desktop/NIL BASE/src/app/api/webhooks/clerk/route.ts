/**
 * Clerk webhook handler — /api/webhooks/clerk
 *
 * Security: Every request is verified using the svix signature headers before
 * any payload is parsed or acted on. Unverified requests are rejected with 400.
 *
 * Handled events:
 *   user.created            → upsert internal User record
 *   user.updated            → upsert internal User record (email/name/mfa sync)
 *   organization.created    → upsert Organization record (idempotent with action-path creation)
 *   organizationMembership.created  → upsert OrgMembership
 *   organizationMembership.updated  → upsert OrgMembership (role change)
 *   organizationMembership.deleted  → remove OrgMembership
 *
 * All handlers are idempotent — safe to retry.
 * Malformed or unrecognized payloads are silently discarded (200 response).
 * Access is never granted on a malformed payload.
 */
import { NextResponse } from "next/server";
import { Webhook } from "svix";
import { logger } from "@/lib/observability";
import {
  upsertUserFromClerk,
  syncMembershipFromClerkWebhook,
  removeMembershipFromClerkWebhook,
} from "@/modules/users-and-membership";
import { syncOrgFromClerkWebhook } from "@/modules/orgs";

const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;

export async function POST(req: Request) {
  if (!WEBHOOK_SECRET) {
    logger.error("clerk.webhook: CLERK_WEBHOOK_SECRET is not configured");
    return new NextResponse("Webhook secret not configured", { status: 500 });
  }

  const svixId = req.headers.get("svix-id");
  const svixTimestamp = req.headers.get("svix-timestamp");
  const svixSignature = req.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    logger.warn("clerk.webhook: missing svix signature headers");
    return new NextResponse("Missing signature headers", { status: 400 });
  }

  let body: string;
  try {
    body = await req.text();
  } catch {
    return new NextResponse("Could not read request body", { status: 400 });
  }

  const wh = new Webhook(WEBHOOK_SECRET);
  let event: ClerkWebhookEvent;

  try {
    event = wh.verify(body, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    }) as ClerkWebhookEvent;
  } catch (err) {
    logger.warn("clerk.webhook: signature verification failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return new NextResponse("Invalid signature", { status: 400 });
  }

  try {
    await handleEvent(event);
  } catch (err) {
    logger.error("clerk.webhook: handler threw unexpectedly", {
      eventType: event.type,
      err: err instanceof Error ? err.message : String(err),
    });
    // Return 200 so Clerk does not retry (the error is logged for investigation).
    // If a retry is desired, return 500 here instead.
  }

  return new NextResponse(null, { status: 200 });
}

async function handleEvent(event: ClerkWebhookEvent): Promise<void> {
  switch (event.type) {
    case "user.created":
    case "user.updated": {
      const data = event.data as ClerkUserData;
      const primaryEmail =
        data.email_addresses?.find((e) => e.id === data.primary_email_address_id)
          ?.email_address ?? data.email_addresses?.[0]?.email_address;

      if (!primaryEmail) {
        logger.warn("clerk.webhook: user event has no email — skipping", {
          clerkUserId: data.id,
          eventType: event.type,
        });
        return;
      }

      const fullName = [data.first_name, data.last_name]
        .filter(Boolean)
        .join(" ")
        .trim() || primaryEmail;

      await upsertUserFromClerk({
        clerkUserId: data.id,
        email: primaryEmail,
        name: fullName,
        mfaEnabled: data.two_factor_enabled ?? false,
      });

      logger.info("clerk.webhook: user synced", {
        clerkUserId: data.id,
        eventType: event.type,
      });
      break;
    }

    case "organization.created": {
      const data = event.data as ClerkOrgData;
      if (!data.id || !data.name) {
        logger.warn("clerk.webhook: organization event missing fields", {
          eventType: event.type,
        });
        return;
      }

      await syncOrgFromClerkWebhook({
        clerkOrgId: data.id,
        name: data.name,
      });

      logger.info("clerk.webhook: org synced", { clerkOrgId: data.id });
      break;
    }

    case "organizationMembership.created":
    case "organizationMembership.updated": {
      const data = event.data as ClerkMembershipData;
      const clerkOrgId = data.organization?.id;
      const clerkUserId = data.public_user_data?.user_id;
      const clerkRole = data.role;

      if (!clerkOrgId || !clerkUserId || !clerkRole) {
        logger.warn("clerk.webhook: membership event missing required fields", {
          eventType: event.type,
        });
        return;
      }

      const mappedRole = mapClerkRole(clerkRole);
      if (!mappedRole) {
        logger.warn("clerk.webhook: unrecognized Clerk role — skipping", {
          clerkRole,
          eventType: event.type,
        });
        return;
      }

      await syncMembershipFromClerkWebhook({
        clerkOrgId,
        clerkUserId,
        role: mappedRole,
      });

      logger.info("clerk.webhook: membership synced", {
        clerkOrgId,
        clerkUserId,
        eventType: event.type,
      });
      break;
    }

    case "organizationMembership.deleted": {
      const data = event.data as ClerkMembershipData;
      const clerkOrgId = data.organization?.id;
      const clerkUserId = data.public_user_data?.user_id;

      if (!clerkOrgId || !clerkUserId) {
        logger.warn(
          "clerk.webhook: membership deleted event missing required fields",
          { eventType: event.type },
        );
        return;
      }

      await removeMembershipFromClerkWebhook({ clerkOrgId, clerkUserId });

      logger.info("clerk.webhook: membership removed", {
        clerkOrgId,
        clerkUserId,
      });
      break;
    }

    default:
      // Unhandled event types are silently ignored.
      break;
  }
}

/**
 * Maps a Clerk role string to the internal OrgRole enum value.
 * Returns null for unrecognized roles, which causes the event to be skipped.
 *
 * Role-mapping change (least-privilege fix):
 *   - "org:admin"  → OWNER  (Clerk org admin = NIL Base organization owner)
 *   - "org:member" → VIEWER (safe read-only default; actual role is reconciled
 *     from the pending invitation record in syncMembershipFromClerkWebhook)
 *
 * Why VIEWER instead of ADVISOR for org:member:
 *   When an invitation is created, we send Clerk role "org:member" regardless of
 *   the selected app role. The Clerk webhook therefore always fires with "org:member",
 *   but our invitation record holds the operator's intended role. The membership sync
 *   reads the pending invitation and promotes to that role. If no matching invitation
 *   is found (e.g. the user was added directly in the Clerk dashboard), VIEWER is the
 *   safest default because it grants read-only access without write or review
 *   permissions. An owner can always upgrade the role manually afterward.
 */
function mapClerkRole(
  clerkRole: string,
): "OWNER" | "ADVISOR" | "REVIEWER" | "VIEWER" | "ATHLETE" | null {
  const map: Record<
    string,
    "OWNER" | "ADVISOR" | "REVIEWER" | "VIEWER" | "ATHLETE"
  > = {
    "org:admin": "OWNER",
    "org:member": "VIEWER",
    // Passthrough for direct Clerk custom role names (used in dev/admin tooling).
    OWNER: "OWNER",
    ADVISOR: "ADVISOR",
    REVIEWER: "REVIEWER",
    VIEWER: "VIEWER",
    ATHLETE: "ATHLETE",
  };
  return map[clerkRole] ?? null;
}

// ---------- Narrow payload types (only fields we actually use) ----------

interface ClerkWebhookEvent {
  type: string;
  data: unknown;
}

interface ClerkUserData {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  two_factor_enabled?: boolean;
  primary_email_address_id?: string | null;
  email_addresses?: Array<{ id: string; email_address: string }>;
}

interface ClerkOrgData {
  id: string;
  name: string;
}

interface ClerkMembershipData {
  role: string;
  organization?: { id: string };
  public_user_data?: { user_id: string };
}

import { z } from "zod";
import { TransientDependencyError } from "@/lib/errors";
import {
  upsertUserFromClerk,
  syncMembershipFromClerkWebhook,
  removeMembershipFromClerkWebhook,
  deprovisionUserFromClerkWebhook,
} from "@/modules/users-and-membership";
import { syncOrgFromClerkWebhook } from "@/modules/orgs";
import { db } from "@/lib/database";
import { logger } from "@/lib/observability";
import { CLERK_RECEIPT_STATUSES } from "./constants";
import {
  clearMembershipRevocationIfNewer,
  isMembershipRevokedAt,
  MEMBERSHIP_REVOCATION_SOURCES,
  recordMembershipRevocation,
} from "./revocations";

const clerkUserDataSchema = z.object({
  id: z.string().min(1),
  first_name: z.string().nullable().optional(),
  last_name: z.string().nullable().optional(),
  two_factor_enabled: z.boolean().optional(),
  primary_email_address_id: z.string().nullable().optional(),
  email_addresses: z
    .array(
      z.object({
        id: z.string(),
        email_address: z.string().email(),
      }),
    )
    .optional(),
});

const clerkDeletedUserDataSchema = z.object({
  id: z.string().min(1),
});

const clerkOrgDataSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

const clerkMembershipDataSchema = z.object({
  role: z.string().min(1),
  organization: z
    .object({
      id: z.string().min(1),
    })
    .optional(),
  public_user_data: z
    .object({
      user_id: z.string().min(1),
    })
    .optional(),
});

const clerkSessionDataSchema = z.object({
  id: z.string().min(1).optional(),
  user_id: z.string().min(1),
});

export function mapClerkRole(
  clerkRole: string,
): "OWNER" | "ADVISOR" | "REVIEWER" | "VIEWER" | "ATHLETE" | null {
  const map: Record<
    string,
    "OWNER" | "ADVISOR" | "REVIEWER" | "VIEWER" | "ATHLETE"
  > = {
    "org:admin": "OWNER",
    "org:member": "VIEWER",
    OWNER: "OWNER",
    ADVISOR: "ADVISOR",
    REVIEWER: "REVIEWER",
    VIEWER: "VIEWER",
    ATHLETE: "ATHLETE",
  };
  return map[clerkRole] ?? null;
}

function membershipSubject(data: z.infer<typeof clerkMembershipDataSchema>): {
  clerkOrgId: string;
  clerkUserId: string;
} | null {
  const clerkOrgId = data.organization?.id;
  const clerkUserId = data.public_user_data?.user_id;
  if (!clerkOrgId || !clerkUserId) return null;
  return { clerkOrgId, clerkUserId };
}

async function hasLaterProcessedMembershipDelete(
  clerkOrgId: string,
  clerkUserId: string,
  currentTimestamp: Date,
): Promise<boolean> {
  const receipts = await db.clerkWebhookReceipt.findMany({
    where: {
      eventType: "organizationMembership.deleted",
      status: CLERK_RECEIPT_STATUSES.PROCESSED,
      svixTimestamp: { gt: currentTimestamp },
    },
    select: { payload: true },
    take: 50,
  });
  return receipts.some((row) => {
    const parsed = clerkMembershipDataSchema.safeParse(
      (row.payload as { data?: unknown } | null)?.data ?? row.payload,
    );
    if (!parsed.success) return false;
    const subject = membershipSubject(parsed.data);
    return subject?.clerkOrgId === clerkOrgId && subject.clerkUserId === clerkUserId;
  });
}

export async function applyClerkEvent(event: {
  type: string;
  data: unknown;
  svixTimestamp: Date;
}): Promise<"processed" | "unsupported"> {
  switch (event.type) {
    case "user.created":
    case "user.updated": {
      const parsed = clerkUserDataSchema.safeParse(event.data);
      if (!parsed.success) {
        logger.warn("clerk.webhook.invalid_user_payload", {
          eventType: event.type,
          issues: parsed.error.issues.map((issue) => issue.message),
        });
        return "unsupported";
      }

      const data = parsed.data;
      const primaryEmail =
        data.email_addresses?.find((e) => e.id === data.primary_email_address_id)
          ?.email_address ?? data.email_addresses?.[0]?.email_address;

      if (!primaryEmail) {
        logger.warn("clerk.webhook: user event has no email — skipping", {
          clerkUserId: data.id,
          eventType: event.type,
        });
        return "unsupported";
      }

      const fullName =
        [data.first_name, data.last_name].filter(Boolean).join(" ").trim() || primaryEmail;

      await upsertUserFromClerk({
        clerkUserId: data.id,
        email: primaryEmail,
        name: fullName,
        mfaEnabled: data.two_factor_enabled ?? false,
      });
      return "processed";
    }

    case "user.deleted": {
      const parsed = clerkDeletedUserDataSchema.safeParse(event.data);
      if (!parsed.success) {
        logger.warn("clerk.webhook.invalid_user_deleted_payload", {
          eventType: event.type,
          issues: parsed.error.issues.map((issue) => issue.message),
        });
        return "unsupported";
      }
      await deprovisionUserFromClerkWebhook(parsed.data.id);
      return "processed";
    }

    case "session.created": {
      const parsed = clerkSessionDataSchema.safeParse(event.data);
      if (!parsed.success) {
        logger.warn("clerk.webhook.invalid_session_payload", {
          eventType: event.type,
          issues: parsed.error.issues.map((issue) => issue.message),
        });
        return "unsupported";
      }
      return "processed";
    }

    case "organization.created": {
      const parsed = clerkOrgDataSchema.safeParse(event.data);
      if (!parsed.success) {
        logger.warn("clerk.webhook.invalid_organization_payload", {
          eventType: event.type,
          issues: parsed.error.issues.map((issue) => issue.message),
        });
        return "unsupported";
      }
      await syncOrgFromClerkWebhook({
        clerkOrgId: parsed.data.id,
        name: parsed.data.name,
      });
      return "processed";
    }

    case "organizationMembership.created":
    case "organizationMembership.updated": {
      const parsed = clerkMembershipDataSchema.safeParse(event.data);
      if (!parsed.success) {
        logger.warn("clerk.webhook.invalid_membership_payload", {
          eventType: event.type,
          issues: parsed.error.issues.map((issue) => issue.message),
        });
        return "unsupported";
      }

      const subject = membershipSubject(parsed.data);
      if (!subject) {
        logger.warn("clerk.webhook: membership event missing required fields", {
          eventType: event.type,
        });
        return "unsupported";
      }

      const mappedRole = mapClerkRole(parsed.data.role);
      if (!mappedRole) {
        logger.warn("clerk.webhook: unrecognized Clerk role — skipping", {
          clerkRole: parsed.data.role,
          eventType: event.type,
        });
        return "unsupported";
      }

      if (
        await hasLaterProcessedMembershipDelete(
          subject.clerkOrgId,
          subject.clerkUserId,
          event.svixTimestamp,
        )
      ) {
        logger.info("clerk.webhook: skipped stale membership upsert after later delete", {
          clerkOrgId: subject.clerkOrgId,
          clerkUserId: subject.clerkUserId,
        });
        return "processed";
      }

      if (
        await isMembershipRevokedAt({
          clerkOrgId: subject.clerkOrgId,
          clerkUserId: subject.clerkUserId,
          eventTimestamp: event.svixTimestamp,
        })
      ) {
        logger.info("clerk.webhook: skipped stale membership upsert after revocation watermark", {
          clerkOrgId: subject.clerkOrgId,
          clerkUserId: subject.clerkUserId,
        });
        return "processed";
      }

      const membership = await syncMembershipFromClerkWebhook({
        clerkOrgId: subject.clerkOrgId,
        clerkUserId: subject.clerkUserId,
        role: mappedRole,
      });
      if (!membership) {
        throw new TransientDependencyError(
          "Membership synchronization is waiting for the local user or organization record.",
        );
      }
      await clearMembershipRevocationIfNewer({
        clerkOrgId: subject.clerkOrgId,
        clerkUserId: subject.clerkUserId,
        eventTimestamp: event.svixTimestamp,
      });
      return "processed";
    }

    case "organizationMembership.deleted": {
      const parsed = clerkMembershipDataSchema.safeParse(event.data);
      if (!parsed.success) {
        logger.warn("clerk.webhook.invalid_membership_deleted_payload", {
          eventType: event.type,
          issues: parsed.error.issues.map((issue) => issue.message),
        });
        return "unsupported";
      }
      const subject = membershipSubject(parsed.data);
      if (!subject) {
        logger.warn("clerk.webhook: membership deleted event missing required fields", {
          eventType: event.type,
        });
        return "unsupported";
      }
      await removeMembershipFromClerkWebhook(subject);
      await recordMembershipRevocation({
        clerkOrgId: subject.clerkOrgId,
        clerkUserId: subject.clerkUserId,
        revokedAt: event.svixTimestamp,
        source: MEMBERSHIP_REVOCATION_SOURCES.WEBHOOK,
      });
      return "processed";
    }

    default:
      logger.debug("clerk.webhook: event ignored", { eventType: event.type });
      return "unsupported";
  }
}

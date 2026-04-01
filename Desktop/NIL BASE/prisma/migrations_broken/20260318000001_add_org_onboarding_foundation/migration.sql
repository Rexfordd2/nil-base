-- Migration: add_org_onboarding_foundation
-- Additive changes only. No columns removed or renamed.
--
-- Run: npx prisma migrate deploy  (production)
--      npx prisma migrate dev     (local dev — will generate this file automatically if not present)

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED');

-- AlterTable: add nullable activeOrganizationId FK to users
ALTER TABLE "users" ADD COLUMN "activeOrganizationId" UUID;

-- CreateIndex: index on users.activeOrganizationId
CREATE INDEX "users_activeOrganizationId_idx" ON "users"("activeOrganizationId");

-- AddForeignKey: users.activeOrganizationId → organizations.id (SET NULL on delete)
ALTER TABLE "users" ADD CONSTRAINT "users_activeOrganizationId_fkey"
  FOREIGN KEY ("activeOrganizationId") REFERENCES "organizations"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: org_invitations
CREATE TABLE "org_invitations" (
    "id"                UUID         NOT NULL DEFAULT gen_random_uuid(),
    "organizationId"    UUID         NOT NULL,
    "email"             TEXT         NOT NULL,
    "role"              "OrganizationRole" NOT NULL,
    "status"            "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "invitedByUserId"   UUID         NOT NULL,
    "clerkInvitationId" TEXT,
    "expiresAt"         TIMESTAMP(3),
    "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"         TIMESTAMP(3) NOT NULL,

    CONSTRAINT "org_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: unique on clerkInvitationId (nullable)
CREATE UNIQUE INDEX "org_invitations_clerkInvitationId_key"
  ON "org_invitations"("clerkInvitationId");

-- CreateIndex: composite index for org + status queries
CREATE INDEX "org_invitations_organizationId_status_idx"
  ON "org_invitations"("organizationId", "status");

-- CreateIndex: composite index for email lookups
CREATE INDEX "org_invitations_email_status_idx"
  ON "org_invitations"("email", "status");

-- AddForeignKey: org_invitations.organizationId → organizations.id
ALTER TABLE "org_invitations" ADD CONSTRAINT "org_invitations_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: org_invitations.invitedByUserId → users.id
ALTER TABLE "org_invitations" ADD CONSTRAINT "org_invitations_invitedByUserId_fkey"
  FOREIGN KEY ("invitedByUserId") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

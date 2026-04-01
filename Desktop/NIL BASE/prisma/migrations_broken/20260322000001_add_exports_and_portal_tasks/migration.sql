-- Migration: add_exports_and_portal_tasks
-- Additive changes only. No columns removed or renamed.
--
-- Run: npx prisma migrate deploy  (production)
--      npx prisma migrate dev     (local dev)
--
-- Changes:
--   1. New enums: ExportArtifactStatus, ExportArtifactType, PortalTaskStatus, PortalTaskType
--   2. Extend TimelineEventType with portal and export event values
--   3. Add Athlete.portalUserId nullable FK
--   4. Add Document.portalTaskId and Document.submittedByAthleteUserId nullable FKs
--   5. New table: export_artifacts
--   6. New table: portal_tasks
--   7. New indexes on altered tables

-- ── New enums ─────────────────────────────────────────────────────────────────

CREATE TYPE "ExportArtifactStatus" AS ENUM ('QUEUED', 'PROCESSING', 'READY', 'FAILED');
CREATE TYPE "ExportArtifactType"   AS ENUM ('PACKET_PDF', 'AUDIT_CSV', 'RECORD_CSV');
CREATE TYPE "PortalTaskStatus"     AS ENUM ('PENDING', 'COMPLETE', 'REJECTED');
CREATE TYPE "PortalTaskType"       AS ENUM ('MISSING_EVIDENCE', 'APPROVAL_REQUIRED');

-- ── Extend TimelineEventType ──────────────────────────────────────────────────

ALTER TYPE "TimelineEventType" ADD VALUE 'EVIDENCE_SUBMITTED';
ALTER TYPE "TimelineEventType" ADD VALUE 'ACTION_APPROVED';
ALTER TYPE "TimelineEventType" ADD VALUE 'SUBMISSION_REJECTED';
ALTER TYPE "TimelineEventType" ADD VALUE 'EXPORT_GENERATED';

-- ── Alter athletes — add portalUserId ────────────────────────────────────────

ALTER TABLE "athletes" ADD COLUMN "portalUserId" UUID;

CREATE UNIQUE INDEX "athletes_portalUserId_key" ON "athletes"("portalUserId");
CREATE INDEX "athletes_portalUserId_idx" ON "athletes"("portalUserId");

ALTER TABLE "athletes" ADD CONSTRAINT "athletes_portalUserId_fkey"
  FOREIGN KEY ("portalUserId") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- ── New table: export_artifacts ───────────────────────────────────────────────

CREATE TABLE "export_artifacts" (
    "id"                UUID         NOT NULL DEFAULT gen_random_uuid(),
    "organizationId"    UUID         NOT NULL,
    "type"              "ExportArtifactType"   NOT NULL,
    "status"            "ExportArtifactStatus" NOT NULL DEFAULT 'QUEUED',
    "packetId"          UUID,
    "dealId"            UUID,
    "athleteId"         UUID,
    "storageKey"        TEXT,
    "mimeType"          TEXT,
    "filename"          TEXT,
    "metadataJson"      JSONB,
    "failureReason"     TEXT,
    "requestedByUserId" UUID         NOT NULL,
    "completedAt"       TIMESTAMP(3),
    "failedAt"          TIMESTAMP(3),
    "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"         TIMESTAMP(3) NOT NULL,

    CONSTRAINT "export_artifacts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "export_artifacts_organizationId_type_status_createdAt_idx"
  ON "export_artifacts"("organizationId", "type", "status", "createdAt");
CREATE INDEX "export_artifacts_organizationId_packetId_idx"
  ON "export_artifacts"("organizationId", "packetId");
CREATE INDEX "export_artifacts_organizationId_dealId_idx"
  ON "export_artifacts"("organizationId", "dealId");
CREATE INDEX "export_artifacts_requestedByUserId_idx"
  ON "export_artifacts"("requestedByUserId");

ALTER TABLE "export_artifacts" ADD CONSTRAINT "export_artifacts_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "export_artifacts" ADD CONSTRAINT "export_artifacts_requestedByUserId_fkey"
  FOREIGN KEY ("requestedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── New table: portal_tasks ───────────────────────────────────────────────────

CREATE TABLE "portal_tasks" (
    "id"                     UUID         NOT NULL DEFAULT gen_random_uuid(),
    "organizationId"         UUID         NOT NULL,
    "athleteId"              UUID         NOT NULL,
    "dealId"                 UUID         NOT NULL,
    "packetId"               UUID,
    "type"                   "PortalTaskType"   NOT NULL,
    "status"                 "PortalTaskStatus" NOT NULL DEFAULT 'PENDING',
    "title"                  TEXT         NOT NULL,
    "description"            TEXT,
    "checklistCode"          TEXT,
    "requestedDocumentLabel" TEXT,
    "requiresApproval"       BOOLEAN      NOT NULL DEFAULT false,
    "dueDate"                TIMESTAMP(3),
    "createdByUserId"        UUID         NOT NULL,
    "completedAt"            TIMESTAMP(3),
    "rejectedAt"             TIMESTAMP(3),
    "rejectionReason"        TEXT,
    "createdAt"              TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"              TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portal_tasks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "portal_tasks_organizationId_athleteId_status_idx"
  ON "portal_tasks"("organizationId", "athleteId", "status");
CREATE INDEX "portal_tasks_organizationId_dealId_status_idx"
  ON "portal_tasks"("organizationId", "dealId", "status");
CREATE INDEX "portal_tasks_createdByUserId_idx"
  ON "portal_tasks"("createdByUserId");

ALTER TABLE "portal_tasks" ADD CONSTRAINT "portal_tasks_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "portal_tasks" ADD CONSTRAINT "portal_tasks_athleteId_fkey"
  FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "portal_tasks" ADD CONSTRAINT "portal_tasks_dealId_fkey"
  FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "portal_tasks" ADD CONSTRAINT "portal_tasks_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── Alter documents — add portal fields ───────────────────────────────────────

ALTER TABLE "documents" ADD COLUMN "portalTaskId"             UUID;
ALTER TABLE "documents" ADD COLUMN "submittedByAthleteUserId" UUID;

CREATE INDEX "documents_portalTaskId_idx" ON "documents"("portalTaskId");

ALTER TABLE "documents" ADD CONSTRAINT "documents_portalTaskId_fkey"
  FOREIGN KEY ("portalTaskId") REFERENCES "portal_tasks"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "documents" ADD CONSTRAINT "documents_submittedByAthleteUserId_fkey"
  FOREIGN KEY ("submittedByAthleteUserId") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

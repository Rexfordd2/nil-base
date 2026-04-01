-- CreateEnum
CREATE TYPE "OrganizationType" AS ENUM ('COLLECTIVE', 'AGENCY', 'LAW_FIRM', 'OPERATOR');

-- CreateEnum
CREATE TYPE "OrganizationRole" AS ENUM ('OWNER', 'ADVISOR', 'REVIEWER', 'VIEWER', 'ATHLETE');

-- CreateEnum
CREATE TYPE "AthleteEligibilityStatus" AS ENUM ('ACTIVE', 'TRANSFERRED', 'GRADUATED', 'EXHAUSTED');

-- CreateEnum
CREATE TYPE "SchoolTransferType" AS ENUM ('PORTAL', 'GRADUATE', 'MEDICAL');

-- CreateEnum
CREATE TYPE "DealCategory" AS ENUM ('ENDORSEMENT', 'APPEARANCE', 'SOCIAL_MEDIA', 'LICENSING', 'ASSOCIATED_ENTITY', 'OTHER');

-- CreateEnum
CREATE TYPE "DealStatus" AS ENUM ('DRAFT', 'REVIEW', 'NEEDS_INFO', 'READY', 'SUBMITTED', 'REVISED', 'CLOSED');

-- CreateEnum
CREATE TYPE "DealSourceTag" AS ENUM ('EMAIL', 'DM', 'INTAKE_FORM', 'DOCUMENT_UPLOAD', 'MANUAL');

-- CreateEnum
CREATE TYPE "CompensationStructure" AS ENUM ('FLAT_FEE', 'ROYALTY', 'EQUITY', 'IN_KIND', 'HYBRID');

-- CreateEnum
CREATE TYPE "DeliverableCompletionState" AS ENUM ('PENDING', 'COMPLETE', 'WAIVED');

-- CreateEnum
CREATE TYPE "RiskSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "RiskIssueStatus" AS ENUM ('OPEN', 'NEEDS_REVIEW', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "DocumentExtractionStatus" AS ENUM ('PENDING', 'PROCESSING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "TimelineEventType" AS ENUM ('RECRUITING_CONTACT', 'SCHOOL_ENROLLMENT', 'TRANSFER_INITIATED', 'TRANSFER_COMPLETED', 'DEAL_OPENED', 'DEAL_SUBMITTED', 'DEAL_REVISED', 'DEAL_CLOSED', 'COMMUNICATION_LOGGED', 'NOTE', 'EVIDENCE_SUBMITTED', 'ACTION_APPROVED', 'SUBMISSION_REJECTED', 'EXPORT_GENERATED', 'PACKET_GENERATED', 'TASK_CREATED', 'REVIEWER_ASSIGNED');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED');

-- CreateEnum
CREATE TYPE "ExportArtifactStatus" AS ENUM ('QUEUED', 'PROCESSING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "ExportArtifactType" AS ENUM ('PACKET_PDF', 'AUDIT_CSV', 'RECORD_CSV');

-- CreateEnum
CREATE TYPE "PortalTaskStatus" AS ENUM ('PENDING', 'COMPLETE', 'REJECTED');

-- CreateEnum
CREATE TYPE "PortalTaskType" AS ENUM ('MISSING_EVIDENCE', 'APPROVAL_REQUIRED');

-- CreateEnum
CREATE TYPE "AiRunJobType" AS ENUM ('DOCUMENT_EXTRACTION', 'PACKET_SUMMARY', 'FOLLOW_UP_QUESTIONS');

-- CreateEnum
CREATE TYPE "AiRunStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "AiSuggestionKind" AS ENUM ('CLAUSE_EXTRACTION', 'KEY_TERM', 'RED_FLAG', 'PACKET_SUMMARY', 'FOLLOW_UP_QUESTION');

-- CreateEnum
CREATE TYPE "AiSuggestionStatus" AS ENUM ('PENDING_REVIEW', 'ACCEPTED', 'REJECTED', 'EDITED');

-- CreateEnum
CREATE TYPE "DealMetricEventType" AS ENUM ('INTAKE_STARTED', 'REVIEWER_FIRST_TOUCHED', 'REVIEWER_FIRST_MUTATION', 'PACKET_FIRST_GENERATED', 'DEAL_REACHED_READY', 'DEAL_REVISED_INTERNALLY');

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "clerkOrgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "OrganizationType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "clerkUserId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "activeOrganizationId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_memberships" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "OrganizationRole" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "athletes" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "dateOfBirth" TIMESTAMP(3),
    "sport" TEXT NOT NULL,
    "position" TEXT,
    "eligibilityStatus" "AthleteEligibilityStatus" NOT NULL,
    "createdById" UUID NOT NULL,
    "portalUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "athletes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_histories" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "athleteId" UUID NOT NULL,
    "institution" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "transferType" "SchoolTransferType",
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "school_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "athlete_advisors" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "athleteId" UUID NOT NULL,
    "userId" UUID,
    "name" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "athlete_advisors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "athlete_guardians" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "athleteId" UUID NOT NULL,
    "userId" UUID,
    "name" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "athlete_guardians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "athlete_notes" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "athleteId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "athlete_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deals" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "athleteId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "category" "DealCategory" NOT NULL,
    "status" "DealStatus" NOT NULL DEFAULT 'DRAFT',
    "sourceTag" "DealSourceTag" NOT NULL DEFAULT 'MANUAL',
    "counterpartyName" TEXT,
    "counterpartyType" TEXT,
    "compensationValue" DECIMAL(12,2),
    "compensationStructure" "CompensationStructure",
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "assignedReviewerId" UUID,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_revisions" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "revisionNumber" INTEGER NOT NULL,
    "snapshotJson" JSONB NOT NULL,
    "changedById" UUID NOT NULL,
    "changeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_parties" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deal_parties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliverables" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3),
    "completionState" "DeliverableCompletionState" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deliverables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_issues" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "severity" "RiskSeverity" NOT NULL,
    "status" "RiskIssueStatus" NOT NULL DEFAULT 'OPEN',
    "reviewerId" UUID,
    "note" TEXT,
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "aiGenerated" BOOLEAN NOT NULL DEFAULT false,
    "sourceSnippet" TEXT,
    "aiSuggestionId" UUID,

    CONSTRAINT "risk_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "athleteId" UUID,
    "dealId" UUID,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "extractionStatus" "DocumentExtractionStatus" NOT NULL DEFAULT 'PENDING',
    "uploadedById" UUID NOT NULL,
    "portalTaskId" UUID,
    "submittedByAthleteUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "packets" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "summary" TEXT,
    "summaryJson" JSONB,
    "evidenceChecklistJson" JSONB,
    "manifestJson" JSONB,
    "includedDocumentIds" JSONB,
    "dealRevisionNumber" INTEGER,
    "generatedById" UUID NOT NULL,
    "exportedAt" TIMESTAMP(3),
    "exportedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "summaryAiGenerated" BOOLEAN NOT NULL DEFAULT false,
    "summarySourceSnippets" JSONB,
    "aiSuggestionId" UUID,

    CONSTRAINT "packets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "export_artifacts" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "type" "ExportArtifactType" NOT NULL,
    "status" "ExportArtifactStatus" NOT NULL DEFAULT 'QUEUED',
    "packetId" UUID,
    "dealId" UUID,
    "athleteId" UUID,
    "storageKey" TEXT,
    "mimeType" TEXT,
    "filename" TEXT,
    "metadataJson" JSONB,
    "failureReason" TEXT,
    "requestedByUserId" UUID NOT NULL,
    "completedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "export_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portal_tasks" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "athleteId" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "packetId" UUID,
    "type" "PortalTaskType" NOT NULL,
    "status" "PortalTaskStatus" NOT NULL DEFAULT 'PENDING',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "checklistCode" TEXT,
    "requestedDocumentLabel" TEXT,
    "requiresApproval" BOOLEAN NOT NULL DEFAULT false,
    "dueDate" TIMESTAMP(3),
    "createdByUserId" UUID NOT NULL,
    "completedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portal_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timeline_events" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "athleteId" UUID NOT NULL,
    "dealId" UUID,
    "actorUserId" UUID,
    "eventType" "TimelineEventType" NOT NULL,
    "note" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dedupeKey" TEXT,

    CONSTRAINT "timeline_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "actorUserId" UUID,
    "before" JSONB,
    "after" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "recipientUserId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "linkedEntityType" TEXT,
    "linkedEntityId" UUID,
    "dedupeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_runs" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "jobType" "AiRunJobType" NOT NULL,
    "status" "AiRunStatus" NOT NULL DEFAULT 'PENDING',
    "documentId" UUID,
    "dealId" UUID,
    "packetId" UUID,
    "inputContextJson" JSONB,
    "modelId" TEXT,
    "outputRaw" TEXT,
    "latencyMs" INTEGER,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_suggestions" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "dealId" UUID,
    "documentId" UUID,
    "packetId" UUID,
    "kind" "AiSuggestionKind" NOT NULL,
    "label" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "sourceSnippet" TEXT,
    "editedContent" TEXT,
    "status" "AiSuggestionStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "reviewerNote" TEXT,
    "decidedByUserId" UUID,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_configs" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "reviewRulesJson" JSONB,
    "issueTypesCatalogJson" JSONB,
    "workflowTemplateJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "org_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_metric_events" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "eventType" "DealMetricEventType" NOT NULL,
    "metadataJson" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_metric_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_invitations" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" "OrganizationRole" NOT NULL,
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "invitedByUserId" UUID NOT NULL,
    "clerkInvitationId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "org_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_clerkOrgId_key" ON "organizations"("clerkOrgId");

-- CreateIndex
CREATE UNIQUE INDEX "users_clerkUserId_key" ON "users"("clerkUserId");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_activeOrganizationId_idx" ON "users"("activeOrganizationId");

-- CreateIndex
CREATE INDEX "organization_memberships_organizationId_role_idx" ON "organization_memberships"("organizationId", "role");

-- CreateIndex
CREATE INDEX "organization_memberships_userId_idx" ON "organization_memberships"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "organization_memberships_organizationId_userId_key" ON "organization_memberships"("organizationId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "athletes_portalUserId_key" ON "athletes"("portalUserId");

-- CreateIndex
CREATE INDEX "athletes_organizationId_lastName_firstName_idx" ON "athletes"("organizationId", "lastName", "firstName");

-- CreateIndex
CREATE INDEX "athletes_organizationId_sport_idx" ON "athletes"("organizationId", "sport");

-- CreateIndex
CREATE INDEX "athletes_createdById_idx" ON "athletes"("createdById");

-- CreateIndex
CREATE INDEX "athletes_portalUserId_idx" ON "athletes"("portalUserId");

-- CreateIndex
CREATE INDEX "school_histories_organizationId_athleteId_startDate_idx" ON "school_histories"("organizationId", "athleteId", "startDate");

-- CreateIndex
CREATE INDEX "athlete_advisors_organizationId_athleteId_idx" ON "athlete_advisors"("organizationId", "athleteId");

-- CreateIndex
CREATE INDEX "athlete_advisors_userId_idx" ON "athlete_advisors"("userId");

-- CreateIndex
CREATE INDEX "athlete_guardians_organizationId_athleteId_idx" ON "athlete_guardians"("organizationId", "athleteId");

-- CreateIndex
CREATE INDEX "athlete_guardians_userId_idx" ON "athlete_guardians"("userId");

-- CreateIndex
CREATE INDEX "athlete_notes_organizationId_athleteId_createdAt_idx" ON "athlete_notes"("organizationId", "athleteId", "createdAt");

-- CreateIndex
CREATE INDEX "athlete_notes_authorId_idx" ON "athlete_notes"("authorId");

-- CreateIndex
CREATE INDEX "deals_organizationId_status_updatedAt_idx" ON "deals"("organizationId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "deals_organizationId_athleteId_createdAt_idx" ON "deals"("organizationId", "athleteId", "createdAt");

-- CreateIndex
CREATE INDEX "deals_assignedReviewerId_idx" ON "deals"("assignedReviewerId");

-- CreateIndex
CREATE INDEX "deals_createdById_idx" ON "deals"("createdById");

-- CreateIndex
CREATE INDEX "deal_revisions_organizationId_dealId_createdAt_idx" ON "deal_revisions"("organizationId", "dealId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "deal_revisions_dealId_revisionNumber_key" ON "deal_revisions"("dealId", "revisionNumber");

-- CreateIndex
CREATE INDEX "deal_parties_organizationId_dealId_idx" ON "deal_parties"("organizationId", "dealId");

-- CreateIndex
CREATE INDEX "deliverables_organizationId_dealId_completionState_idx" ON "deliverables"("organizationId", "dealId", "completionState");

-- CreateIndex
CREATE INDEX "risk_issues_organizationId_dealId_status_idx" ON "risk_issues"("organizationId", "dealId", "status");

-- CreateIndex
CREATE INDEX "risk_issues_reviewerId_idx" ON "risk_issues"("reviewerId");

-- CreateIndex
CREATE UNIQUE INDEX "documents_storageKey_key" ON "documents"("storageKey");

-- CreateIndex
CREATE INDEX "documents_organizationId_athleteId_createdAt_idx" ON "documents"("organizationId", "athleteId", "createdAt");

-- CreateIndex
CREATE INDEX "documents_organizationId_dealId_createdAt_idx" ON "documents"("organizationId", "dealId", "createdAt");

-- CreateIndex
CREATE INDEX "documents_uploadedById_idx" ON "documents"("uploadedById");

-- CreateIndex
CREATE INDEX "documents_portalTaskId_idx" ON "documents"("portalTaskId");

-- CreateIndex
CREATE INDEX "packets_organizationId_dealId_createdAt_idx" ON "packets"("organizationId", "dealId", "createdAt");

-- CreateIndex
CREATE INDEX "packets_generatedById_idx" ON "packets"("generatedById");

-- CreateIndex
CREATE UNIQUE INDEX "packets_dealId_version_key" ON "packets"("dealId", "version");

-- CreateIndex
CREATE INDEX "export_artifacts_organizationId_type_status_createdAt_idx" ON "export_artifacts"("organizationId", "type", "status", "createdAt");

-- CreateIndex
CREATE INDEX "export_artifacts_organizationId_packetId_idx" ON "export_artifacts"("organizationId", "packetId");

-- CreateIndex
CREATE INDEX "export_artifacts_organizationId_dealId_idx" ON "export_artifacts"("organizationId", "dealId");

-- CreateIndex
CREATE INDEX "export_artifacts_requestedByUserId_idx" ON "export_artifacts"("requestedByUserId");

-- CreateIndex
CREATE INDEX "portal_tasks_organizationId_athleteId_status_idx" ON "portal_tasks"("organizationId", "athleteId", "status");

-- CreateIndex
CREATE INDEX "portal_tasks_organizationId_dealId_status_idx" ON "portal_tasks"("organizationId", "dealId", "status");

-- CreateIndex
CREATE INDEX "portal_tasks_createdByUserId_idx" ON "portal_tasks"("createdByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "timeline_events_dedupeKey_key" ON "timeline_events"("dedupeKey");

-- CreateIndex
CREATE INDEX "timeline_events_organizationId_athleteId_occurredAt_idx" ON "timeline_events"("organizationId", "athleteId", "occurredAt");

-- CreateIndex
CREATE INDEX "timeline_events_organizationId_dealId_occurredAt_idx" ON "timeline_events"("organizationId", "dealId", "occurredAt");

-- CreateIndex
CREATE INDEX "timeline_events_actorUserId_idx" ON "timeline_events"("actorUserId");

-- CreateIndex
CREATE INDEX "audit_events_organizationId_createdAt_idx" ON "audit_events"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_events_organizationId_entityType_entityId_idx" ON "audit_events"("organizationId", "entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_events_actorUserId_idx" ON "audit_events"("actorUserId");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_dedupeKey_key" ON "notifications"("dedupeKey");

-- CreateIndex
CREATE INDEX "notifications_organizationId_recipientUserId_read_createdAt_idx" ON "notifications"("organizationId", "recipientUserId", "read", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_recipientUserId_read_idx" ON "notifications"("recipientUserId", "read");

-- CreateIndex
CREATE INDEX "ai_runs_organizationId_dealId_createdAt_idx" ON "ai_runs"("organizationId", "dealId", "createdAt");

-- CreateIndex
CREATE INDEX "ai_runs_organizationId_documentId_createdAt_idx" ON "ai_runs"("organizationId", "documentId", "createdAt");

-- CreateIndex
CREATE INDEX "ai_runs_organizationId_status_idx" ON "ai_runs"("organizationId", "status");

-- CreateIndex
CREATE INDEX "ai_suggestions_organizationId_dealId_status_idx" ON "ai_suggestions"("organizationId", "dealId", "status");

-- CreateIndex
CREATE INDEX "ai_suggestions_organizationId_documentId_status_idx" ON "ai_suggestions"("organizationId", "documentId", "status");

-- CreateIndex
CREATE INDEX "ai_suggestions_organizationId_runId_idx" ON "ai_suggestions"("organizationId", "runId");

-- CreateIndex
CREATE UNIQUE INDEX "org_configs_organizationId_key" ON "org_configs"("organizationId");

-- CreateIndex
CREATE INDEX "deal_metric_events_organizationId_eventType_occurredAt_idx" ON "deal_metric_events"("organizationId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "deal_metric_events_organizationId_dealId_eventType_idx" ON "deal_metric_events"("organizationId", "dealId", "eventType");

-- CreateIndex
CREATE UNIQUE INDEX "org_invitations_clerkInvitationId_key" ON "org_invitations"("clerkInvitationId");

-- CreateIndex
CREATE INDEX "org_invitations_organizationId_status_idx" ON "org_invitations"("organizationId", "status");

-- CreateIndex
CREATE INDEX "org_invitations_email_status_idx" ON "org_invitations"("email", "status");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_activeOrganizationId_fkey" FOREIGN KEY ("activeOrganizationId") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athletes" ADD CONSTRAINT "athletes_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athletes" ADD CONSTRAINT "athletes_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athletes" ADD CONSTRAINT "athletes_portalUserId_fkey" FOREIGN KEY ("portalUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_histories" ADD CONSTRAINT "school_histories_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_histories" ADD CONSTRAINT "school_histories_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athlete_advisors" ADD CONSTRAINT "athlete_advisors_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athlete_advisors" ADD CONSTRAINT "athlete_advisors_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athlete_advisors" ADD CONSTRAINT "athlete_advisors_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athlete_guardians" ADD CONSTRAINT "athlete_guardians_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athlete_guardians" ADD CONSTRAINT "athlete_guardians_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athlete_guardians" ADD CONSTRAINT "athlete_guardians_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athlete_notes" ADD CONSTRAINT "athlete_notes_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athlete_notes" ADD CONSTRAINT "athlete_notes_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "athlete_notes" ADD CONSTRAINT "athlete_notes_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_assignedReviewerId_fkey" FOREIGN KEY ("assignedReviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_revisions" ADD CONSTRAINT "deal_revisions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_revisions" ADD CONSTRAINT "deal_revisions_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_revisions" ADD CONSTRAINT "deal_revisions_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_parties" ADD CONSTRAINT "deal_parties_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_parties" ADD CONSTRAINT "deal_parties_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliverables" ADD CONSTRAINT "deliverables_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliverables" ADD CONSTRAINT "deliverables_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_issues" ADD CONSTRAINT "risk_issues_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_issues" ADD CONSTRAINT "risk_issues_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_issues" ADD CONSTRAINT "risk_issues_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_submittedByAthleteUserId_fkey" FOREIGN KEY ("submittedByAthleteUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_portalTaskId_fkey" FOREIGN KEY ("portalTaskId") REFERENCES "portal_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packets" ADD CONSTRAINT "packets_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packets" ADD CONSTRAINT "packets_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packets" ADD CONSTRAINT "packets_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_artifacts" ADD CONSTRAINT "export_artifacts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_artifacts" ADD CONSTRAINT "export_artifacts_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_tasks" ADD CONSTRAINT "portal_tasks_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_tasks" ADD CONSTRAINT "portal_tasks_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_tasks" ADD CONSTRAINT "portal_tasks_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_tasks" ADD CONSTRAINT "portal_tasks_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_suggestions" ADD CONSTRAINT "ai_suggestions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_suggestions" ADD CONSTRAINT "ai_suggestions_runId_fkey" FOREIGN KEY ("runId") REFERENCES "ai_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_configs" ADD CONSTRAINT "org_configs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_metric_events" ADD CONSTRAINT "deal_metric_events_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_invitations" ADD CONSTRAINT "org_invitations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_invitations" ADD CONSTRAINT "org_invitations_invitedByUserId_fkey" FOREIGN KEY ("invitedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

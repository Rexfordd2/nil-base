-- Migration: add_ai_support
-- Adds AiRun and AiSuggestion tables, and additive columns to risk_issues and packets.
-- All changes are strictly additive; no existing data is affected.

-- New enum types
CREATE TYPE "AiRunJobType" AS ENUM ('DOCUMENT_EXTRACTION', 'PACKET_SUMMARY', 'FOLLOW_UP_QUESTIONS');
CREATE TYPE "AiRunStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED');
CREATE TYPE "AiSuggestionKind" AS ENUM ('CLAUSE_EXTRACTION', 'KEY_TERM', 'RED_FLAG', 'PACKET_SUMMARY', 'FOLLOW_UP_QUESTION');
CREATE TYPE "AiSuggestionStatus" AS ENUM ('PENDING_REVIEW', 'ACCEPTED', 'REJECTED', 'EDITED');

-- Additive columns on risk_issues
ALTER TABLE "risk_issues" ADD COLUMN "aiGenerated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "risk_issues" ADD COLUMN "sourceSnippet" TEXT;
ALTER TABLE "risk_issues" ADD COLUMN "aiSuggestionId" UUID;

-- Additive columns on packets
ALTER TABLE "packets" ADD COLUMN "summaryAiGenerated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "packets" ADD COLUMN "summarySourceSnippets" JSONB;
ALTER TABLE "packets" ADD COLUMN "aiSuggestionId" UUID;

-- New table: ai_runs
CREATE TABLE "ai_runs" (
    "id"               UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId"   UUID NOT NULL,
    "jobType"          "AiRunJobType" NOT NULL,
    "status"           "AiRunStatus" NOT NULL DEFAULT 'PENDING',
    "documentId"       UUID,
    "dealId"           UUID,
    "packetId"         UUID,
    "inputContextJson" JSONB,
    "modelId"          TEXT,
    "outputRaw"        TEXT,
    "latencyMs"        INTEGER,
    "failureReason"    TEXT,
    "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"        TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ai_runs_pkey" PRIMARY KEY ("id")
);

-- New table: ai_suggestions
CREATE TABLE "ai_suggestions" (
    "id"               UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId"   UUID NOT NULL,
    "runId"            UUID NOT NULL,
    "dealId"           UUID,
    "documentId"       UUID,
    "packetId"         UUID,
    "kind"             "AiSuggestionKind" NOT NULL,
    "label"            TEXT NOT NULL,
    "content"          TEXT NOT NULL,
    "sourceSnippet"    TEXT,
    "editedContent"    TEXT,
    "status"           "AiSuggestionStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "reviewerNote"     TEXT,
    "decidedByUserId"  UUID,
    "decidedAt"        TIMESTAMP(3),
    "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"        TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ai_suggestions_pkey" PRIMARY KEY ("id")
);

-- Foreign keys
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ai_suggestions" ADD CONSTRAINT "ai_suggestions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ai_suggestions" ADD CONSTRAINT "ai_suggestions_runId_fkey" FOREIGN KEY ("runId") REFERENCES "ai_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Indexes
CREATE INDEX "ai_runs_organizationId_dealId_createdAt_idx"     ON "ai_runs"("organizationId", "dealId", "createdAt");
CREATE INDEX "ai_runs_organizationId_documentId_createdAt_idx" ON "ai_runs"("organizationId", "documentId", "createdAt");
CREATE INDEX "ai_runs_organizationId_status_idx"               ON "ai_runs"("organizationId", "status");
CREATE INDEX "ai_suggestions_organizationId_dealId_status_idx" ON "ai_suggestions"("organizationId", "dealId", "status");
CREATE INDEX "ai_suggestions_organizationId_documentId_status_idx" ON "ai_suggestions"("organizationId", "documentId", "status");
CREATE INDEX "ai_suggestions_organizationId_runId_idx"         ON "ai_suggestions"("organizationId", "runId");

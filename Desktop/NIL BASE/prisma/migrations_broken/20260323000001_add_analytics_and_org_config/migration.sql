-- Migration: add_analytics_and_org_config
-- Adds OrgConfig (admin template config) and DealMetricEvent (analytics fact) tables.
-- All changes are strictly additive; no existing data is affected.

-- New enum for metric event types
CREATE TYPE "DealMetricEventType" AS ENUM (
  'INTAKE_STARTED',
  'REVIEWER_FIRST_TOUCHED',
  'REVIEWER_FIRST_MUTATION',
  'PACKET_FIRST_GENERATED',
  'DEAL_REACHED_READY',
  'DEAL_REVISED_INTERNALLY'
);

-- Org-level configuration table (1:1 with organizations)
CREATE TABLE "org_configs" (
    "id"                    UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId"        UUID NOT NULL,
    "reviewRulesJson"       JSONB,
    "issueTypesCatalogJson" JSONB,
    "workflowTemplateJson"  JSONB,
    "createdAt"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"             TIMESTAMP(3) NOT NULL,
    CONSTRAINT "org_configs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "org_configs_organizationId_key" ON "org_configs"("organizationId");

ALTER TABLE "org_configs"
  ADD CONSTRAINT "org_configs_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Analytics fact table: narrow milestone events per deal
CREATE TABLE "deal_metric_events" (
    "id"             UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "dealId"         UUID NOT NULL,
    "eventType"      "DealMetricEventType" NOT NULL,
    "metadataJson"   JSONB,
    "occurredAt"     TIMESTAMP(3) NOT NULL,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "deal_metric_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "deal_metric_events_org_type_occurred_idx"
  ON "deal_metric_events"("organizationId", "eventType", "occurredAt");

CREATE INDEX "deal_metric_events_org_deal_type_idx"
  ON "deal_metric_events"("organizationId", "dealId", "eventType");

ALTER TABLE "deal_metric_events"
  ADD CONSTRAINT "deal_metric_events_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Additive family pathway, commercial posture, and explicit guardian access.
-- Existing deal status values are unchanged.

CREATE TYPE "AgeBand" AS ENUM ('UNDER_18', 'EIGHTEEN_OR_OLDER', 'UNKNOWN');
CREATE TYPE "AthletePathwayKind" AS ENUM ('HIGH_SCHOOL', 'COLLEGE', 'TRANSFER', 'OTHER');
CREATE TYPE "OfficialOutcomeStatus" AS ENUM ('NOT_RECORDED', 'REPORTED_EXTERNALLY', 'EXTERNAL_REVISION_REQUESTED', 'OFFICIALLY_CLEARED_VERIFIED', 'NOT_CLEARED');
CREATE TYPE "ActivityPhase" AS ENUM ('INTAKE', 'FULFILLMENT', 'CLOSED');
CREATE TYPE "GuardianAccessScope" AS ENUM ('NONE', 'MINOR_GUARDIAN', 'ADULT_EXPLICIT');

ALTER TABLE "athlete_guardians"
  ADD COLUMN "portalAuthorized" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "accessScope" "GuardianAccessScope" NOT NULL DEFAULT 'NONE';

CREATE TABLE "athlete_pathway_profiles" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "athleteId" UUID NOT NULL,
  "ageBand" "AgeBand" NOT NULL DEFAULT 'UNKNOWN',
  "jurisdiction" TEXT,
  "pathway" "AthletePathwayKind" NOT NULL DEFAULT 'OTHER',
  "governingBody" TEXT,
  "division" TEXT,
  "schoolName" TEXT,
  "desiredActivity" TEXT,
  "hasProposedDeal" BOOLEAN NOT NULL DEFAULT false,
  "parentInvolved" BOOLEAN NOT NULL DEFAULT false,
  "advisorInvolved" BOOLEAN NOT NULL DEFAULT false,
  "complianceReviewerInvolved" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "athlete_pathway_profiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "deal_commercial_postures" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "dealId" UUID NOT NULL,
  "cashAmount" DECIMAL(12,2),
  "noncashValue" DECIMAL(12,2),
  "contingentValue" DECIMAL(12,2),
  "paymentTiming" TEXT,
  "deliverableSummary" TEXT,
  "timeCommitment" TEXT,
  "termLength" TEXT,
  "renewal" TEXT,
  "geographicScope" TEXT,
  "mediaUsage" TEXT,
  "exclusivity" TEXT,
  "contentOwnership" TEXT,
  "terminationTerms" TEXT,
  "imageRightsAfter" TEXT,
  "disputeResolution" TEXT,
  "representativeFeePercent" DECIMAL(5,2),
  "businessPurpose" TEXT,
  "schoolAffiliation" TEXT,
  "associatedEntity" TEXT,
  "disclosurePlan" TEXT,
  "productOrService" TEXT,
  "audience" TEXT,
  "platform" TEXT,
  "agreementDate" TIMESTAMP(3),
  "writtenTermsOnFile" BOOLEAN NOT NULL DEFAULT false,
  "activityPhase" "ActivityPhase" NOT NULL DEFAULT 'INTAKE',
  "officialOutcome" "OfficialOutcomeStatus" NOT NULL DEFAULT 'NOT_RECORDED',
  "officialSubmissionReference" TEXT,
  "officialOutcomeEvidenceNote" TEXT,
  "officialOutcomeVerifiedAt" TIMESTAMP(3),
  "officialOutcomeVerifiedById" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "deal_commercial_postures_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "athlete_pathway_profiles_athleteId_key" ON "athlete_pathway_profiles"("athleteId");
CREATE INDEX "athlete_pathway_profiles_organizationId_athleteId_idx" ON "athlete_pathway_profiles"("organizationId", "athleteId");
CREATE UNIQUE INDEX "deal_commercial_postures_dealId_key" ON "deal_commercial_postures"("dealId");
CREATE INDEX "deal_commercial_postures_organizationId_officialOutcome_idx" ON "deal_commercial_postures"("organizationId", "officialOutcome");
CREATE INDEX "deal_commercial_postures_organizationId_activityPhase_idx" ON "deal_commercial_postures"("organizationId", "activityPhase");

ALTER TABLE "athlete_pathway_profiles" ADD CONSTRAINT "athlete_pathway_profiles_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "athlete_pathway_profiles" ADD CONSTRAINT "athlete_pathway_profiles_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "deal_commercial_postures" ADD CONSTRAINT "deal_commercial_postures_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "deal_commercial_postures" ADD CONSTRAINT "deal_commercial_postures_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "deal_commercial_postures" ADD CONSTRAINT "deal_commercial_postures_officialOutcomeVerifiedById_fkey" FOREIGN KEY ("officialOutcomeVerifiedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

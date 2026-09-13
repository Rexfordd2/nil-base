-- CreateTable
CREATE TABLE "alumni_programs" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "institution" TEXT NOT NULL,
    "sport" TEXT NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "givingUrl" TEXT,
    "recipientName" TEXT,
    "givingVerifiedAt" TIMESTAMP(3),
    "givingVerifiedById" UUID,
    "givingEvidence" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alumni_programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alumni_supporters" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "company" TEXT,
    "expertise" TEXT,
    "relationshipNotes" TEXT NOT NULL,
    "consentNote" TEXT NOT NULL,
    "consentRecordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alumni_supporters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alumni_preferences" (
    "organizationId" UUID NOT NULL,
    "supporterId" UUID NOT NULL,
    "programId" UUID NOT NULL,

    CONSTRAINT "alumni_preferences_pkey" PRIMARY KEY ("organizationId","supporterId","programId")
);

-- CreateTable
CREATE TABLE "alumni_opportunities" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "programId" UUID NOT NULL,
    "supporterId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "location" TEXT,
    "compensationCents" INTEGER,
    "compensationBasis" TEXT,
    "externalUrl" TEXT,
    "businessPurpose" TEXT,
    "deliverables" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 0,
    "reviewNote" TEXT,
    "policyReference" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" UUID,
    "dealId" UUID,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alumni_opportunities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alumni_activities" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "opportunityId" UUID NOT NULL,
    "participantId" UUID,
    "kind" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "amountCents" INTEGER,
    "evidenceUrl" TEXT,
    "actorUserId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alumni_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "alumni_programs_organizationId_id_key" ON "alumni_programs"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "alumni_programs_organizationId_institution_sport_name_key" ON "alumni_programs"("organizationId", "institution", "sport", "name");

-- CreateIndex
CREATE UNIQUE INDEX "alumni_supporters_organizationId_id_key" ON "alumni_supporters"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "alumni_supporters_organizationId_email_key" ON "alumni_supporters"("organizationId", "email");

-- CreateIndex
CREATE INDEX "alumni_preferences_organizationId_programId_idx" ON "alumni_preferences"("organizationId", "programId");

-- CreateIndex
CREATE UNIQUE INDEX "alumni_opportunities_dealId_key" ON "alumni_opportunities"("dealId");

-- CreateIndex
CREATE INDEX "alumni_opportunities_organizationId_status_updatedAt_idx" ON "alumni_opportunities"("organizationId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "alumni_opportunities_organizationId_programId_kind_idx" ON "alumni_opportunities"("organizationId", "programId", "kind");

-- CreateIndex
CREATE INDEX "alumni_opportunities_organizationId_supporterId_idx" ON "alumni_opportunities"("organizationId", "supporterId");

-- CreateIndex
CREATE UNIQUE INDEX "alumni_opportunities_organizationId_id_key" ON "alumni_opportunities"("organizationId", "id");

-- CreateIndex
CREATE INDEX "alumni_activities_organizationId_opportunityId_createdAt_idx" ON "alumni_activities"("organizationId", "opportunityId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "deals_organizationId_id_key" ON "deals"("organizationId", "id");

-- AddForeignKey
ALTER TABLE "alumni_programs" ADD CONSTRAINT "alumni_programs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_supporters" ADD CONSTRAINT "alumni_supporters_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_preferences" ADD CONSTRAINT "alumni_preferences_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_preferences" ADD CONSTRAINT "alumni_preferences_organizationId_supporterId_fkey" FOREIGN KEY ("organizationId", "supporterId") REFERENCES "alumni_supporters"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_preferences" ADD CONSTRAINT "alumni_preferences_organizationId_programId_fkey" FOREIGN KEY ("organizationId", "programId") REFERENCES "alumni_programs"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_opportunities" ADD CONSTRAINT "alumni_opportunities_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_opportunities" ADD CONSTRAINT "alumni_opportunities_organizationId_programId_fkey" FOREIGN KEY ("organizationId", "programId") REFERENCES "alumni_programs"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_opportunities" ADD CONSTRAINT "alumni_opportunities_organizationId_supporterId_fkey" FOREIGN KEY ("organizationId", "supporterId") REFERENCES "alumni_supporters"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_opportunities" ADD CONSTRAINT "alumni_opportunities_organizationId_dealId_fkey" FOREIGN KEY ("organizationId", "dealId") REFERENCES "deals"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_activities" ADD CONSTRAINT "alumni_activities_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_activities" ADD CONSTRAINT "alumni_activities_organizationId_opportunityId_fkey" FOREIGN KEY ("organizationId", "opportunityId") REFERENCES "alumni_opportunities"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_activities" ADD CONSTRAINT "alumni_activities_organizationId_participantId_fkey" FOREIGN KEY ("organizationId", "participantId") REFERENCES "alumni_supporters"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Atomic worker claims and membership revocation watermarks. Additive only.
-- CreateTable
CREATE TABLE "worker_job_claims" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "jobName" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "leasedUntil" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "worker_job_claims_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "worker_job_claims_organizationId_jobName_entityId_key" ON "worker_job_claims"("organizationId", "jobName", "entityId");

-- CreateIndex
CREATE INDEX "worker_job_claims_status_leasedUntil_idx" ON "worker_job_claims"("status", "leasedUntil");

-- AddForeignKey
ALTER TABLE "worker_job_claims" ADD CONSTRAINT "worker_job_claims_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "membership_revocations" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "clerkUserId" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "membership_revocations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "membership_revocations_organizationId_clerkUserId_key" ON "membership_revocations"("organizationId", "clerkUserId");

-- CreateIndex
CREATE INDEX "membership_revocations_clerkUserId_idx" ON "membership_revocations"("clerkUserId");

-- AddForeignKey
ALTER TABLE "membership_revocations" ADD CONSTRAINT "membership_revocations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

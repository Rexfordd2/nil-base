-- Migration: expand_packet_builder_mvp
-- Additive changes only. Adds structured JSON columns and export tracking
-- to the packets table. No columns removed or renamed.
--
-- Run: npx prisma migrate deploy  (production)
--      npx prisma migrate dev     (local dev)

-- Add structured summary snapshot column
ALTER TABLE "packets" ADD COLUMN "summaryJson" JSONB;

-- Add evidence checklist snapshot column
ALTER TABLE "packets" ADD COLUMN "evidenceChecklistJson" JSONB;

-- Add document manifest snapshot column
ALTER TABLE "packets" ADD COLUMN "manifestJson" JSONB;

-- Add deal revision linkage column
ALTER TABLE "packets" ADD COLUMN "dealRevisionNumber" INTEGER;

-- Add export tracking columns
ALTER TABLE "packets" ADD COLUMN "exportedAt" TIMESTAMP(3);
ALTER TABLE "packets" ADD COLUMN "exportedByUserId" UUID;

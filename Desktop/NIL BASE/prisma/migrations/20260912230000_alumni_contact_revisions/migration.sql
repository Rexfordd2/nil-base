-- Preserve existing contacts without inventing their age/consent attestation.
-- Staff must explicitly attest before new coordination uses an existing contact.
ALTER TABLE "alumni_supporters"
  ADD COLUMN "adultAttestedAt" TIMESTAMP(3),
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;

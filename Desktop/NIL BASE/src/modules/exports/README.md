# Module: exports

**Task graph step:** Phase 2 / step 2.3
**Status:** Stub — not implemented

## Owns
- Export artifact records and lifecycle (QUEUED → PROCESSING → READY → FAILED)
- PDF and CSV generation (via background worker jobs)
- Signed download URL generation

## Security rule
- Export artifacts are stored in S3 under `export_artifacts/` prefix
- Download is always via a short-lived (15-minute) signed URL
- Athletes may only download artifacts for their own linked deals

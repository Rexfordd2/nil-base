# Pilot Limitations

**Audience:** Design-partner pilot users and the operators who onboard them.  
**Scope:** Closed design-partner pilot only. These limitations apply to the current build and must be disclosed to every pilot participant before they begin.

---

## Export Format

### Packet export is a JSON data file, not a PDF

When you click **Export Packet**, you receive a structured `.json` file — not a printable PDF.

The file contains:
- Packet metadata (version, deal revision, generated timestamp, included document count)
- Deal summary (title, category, status, counterparty, compensation)
- Evidence checklist snapshot (present, missing, blocking, follow-ups)
- Document manifest (filename, MIME type, size of each included document)
- AI-generated summary fields if a summary was accepted

**Filename pattern:** `packet-data-export-v<version>-<packet-id>.json`  
**MIME type:** `application/json`

A human-readable PDF export is on the roadmap and is not available in this build. Do not describe the exported file as a PDF in any pilot communication.

> **What to tell design partners:**  
> "The export you receive is a JSON data file. It contains all deal and packet data in machine-readable form. A human-readable PDF export is planned for a future release."

### Audit CSV export is available

The audit trail export (`docs/exports`) produces a `.csv` file with columns:
`id, action, entityType, entityId, actorUserId, before, after, createdAt`

This is a synchronous export — it is generated immediately when requested and does not require a background job.

---

## Email Notifications

Email notifications are **not active** in this build. The worker registers only two job handlers:
- `document.extract` — AI document extraction
- `packet.ai-summary` — AI packet summary draft

The following jobs are **not implemented and not wired**:
- `notification.send-email` — email delivery on status change or task assignment
- `packet.generate-pdf` — PDF rendering
- `export.generate-csv` — async CSV export via worker (the synchronous path in the service layer is active)

In-app notifications (visible in the `/dashboard/notifications` feed and the portal notification banner) are active. Email delivery is not.

> **What to tell design partners:**  
> "Notifications appear inside the product. You will not receive email notifications in the current build."

---

## AI Features

AI features are present but depend on an AI provider key being set in the worker environment.

- If `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` is set in the Railway worker service: document extraction and packet summary jobs will run after uploads and packet generation.
- If neither key is set: the worker starts and processes other jobs, but AI jobs fail immediately with a logged error. The deal workflow is not blocked. All AI-filled fields remain editable manually.

**AI outputs are always labeled.** The UI marks extracted fields and AI-generated summaries with their source. All AI suggestions must be reviewed and accepted or rejected by a human before they affect the authoritative deal record.

**AI extraction failure is graceful.** If extraction fails, the deal proceeds entirely through manual entry. No workflow is blocked by an AI error.

---

## E-Signatures

E-signature flows are out of scope for this build. Document upload is the mechanism for capturing signed agreements. This is a permanent MVP exclusion; see `docs/plan/mvp-task-graph.md`.

---

## Portal and Collaboration

The athlete portal (`/portal`) is active for:
- Viewing pending tasks assigned by the operator
- Submitting evidence (file upload or text) against a task
- Viewing the notification banner

**Not active in the portal:**
- Deal detail editing by the athlete (read-only view only)
- Direct messaging between athlete and advisor

---

## Analytics

Analytics (deal metric events, org metrics snapshot) are implemented but only produce meaningful data once deal workflow activity has occurred. A fresh test org will show zero or null values until at least one deal has moved through the DRAFT → REVIEW → READY pipeline.

The analytics functions require `org:manage` role. REVIEWER and VIEWER roles cannot access analytics.

---

## Performance and Scale

This is a design-partner pilot. It is not load-tested. Acceptable pilot parameters:
- 1–3 orgs
- Up to 20 athletes per org
- Up to 50 active deals total
- File uploads up to standard S3 limits (the worker caps document extraction at `MAX_DOCUMENT_BYTES`)

Do not use the pilot deployment as a production system or for more than a small number of live deals.

---

## Rollback

If a critical issue is discovered after pilot users are onboarded, rollback is possible via the Railway dashboard (click **Rollback** on the previous deployment). If the issue involves a schema migration, a compensating migration must be written and applied manually. `prisma migrate reset` must never be run on any database containing real data.

---

## Support Expectations

This is a closed design-partner pilot with no formal SLA. Support is best-effort. For issues, the operator should:
1. Check Railway web and worker service logs for error lines.
2. Check the in-app audit log for the affected deal.
3. Contact the development team with the Railway deploy SHA, the error log excerpt, and the affected deal ID.

**What is intentionally out of scope for this pilot:**
- Marketplace or brand discovery
- Native mobile apps
- Social feed or creator platform
- Native payments or escrow
- Advanced analytics platform beyond what is built
- E-signature flows
- Email notifications

These exclusions are permanent for the MVP and require a new ADR and explicit approval to revisit.

---

*This document must be shared with all design partners before they begin using the product.*

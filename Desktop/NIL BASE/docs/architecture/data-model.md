# Data Model

This document defines the MVP relational model for NIL Base. All entities live in a single PostgreSQL database accessed through Prisma. The model is designed to support additive migrations; no field or table is removed by a later migration without explicit approval.

## Tenant Isolation Rule

Every entity that contains org-owned data has an `orgId` field. Every Prisma query in the application must include `orgId` in the WHERE clause. This is enforced by integration tests that verify cross-org queries return zero results.

---

## Entity Relationship Overview

```
Organization
  ├── OrgMembership (many users)
  ├── Invitation (many pending)
  ├── Athlete (many)
  │     ├── SchoolHistory (many)
  │     ├── AthleteAdvisor (junction)
  │     ├── AthleteGuardian (junction)
  │     └── TimelineEvent (many)
  ├── Deal (many, linked to Athlete)
  │     ├── Deliverable (many)
  │     ├── DealDocument (junction → Document)
  │     ├── RiskIssue (many)
  │     ├── DealRevision (many versioned snapshots)
  │     ├── Packet (many, versioned)
  │     └── TimelineEvent (many)
  ├── Document (many)
  ├── Task (many)
  ├── AuditEvent (many — append-only)
  ├── Notification (many)
  └── ExportArtifact (many)
```

---

## Entities and Key Fields

### Organization
**Table:** `organizations`

| Field | Type | Notes |
|---|---|---|
| id | cuid | Primary key |
| clerkOrgId | string | Unique, from Clerk — used to sync membership |
| name | string | Display name |
| type | enum | `COLLECTIVE`, `AGENCY`, `LAW_FIRM`, `OPERATOR` |
| billingPlan | enum | `FREE`, `STARTER`, `PRO` — for future enforcement |
| notificationPrefs | JSON | Configurable delivery preferences |
| createdAt | DateTime | |
| updatedAt | DateTime | |

---

### User
**Table:** `users`

| Field | Type | Notes |
|---|---|---|
| id | cuid | Primary key |
| clerkUserId | string | Unique, from Clerk |
| email | string | |
| name | string | |
| mfaEnabled | bool | Synced from Clerk |
| createdAt | DateTime | |
| updatedAt | DateTime | |

---

### OrgMembership
**Table:** `org_memberships`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | |
| userId | FK → User | |
| role | enum | `OWNER`, `ADVISOR`, `REVIEWER`, `VIEWER`, `ATHLETE` |
| createdAt | DateTime | |

Composite unique constraint: `(orgId, userId)`.

---

### Invitation
**Table:** `invitations`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | |
| email | string | Invited email |
| role | enum | Intended role |
| status | enum | `PENDING`, `ACCEPTED`, `REVOKED` |
| invitedById | FK → User | |
| expiresAt | DateTime | |
| createdAt | DateTime | |

---

### Athlete
**Table:** `athletes`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | Tenant scope |
| firstName | string | |
| lastName | string | |
| dateOfBirth | DateTime? | |
| sport | string | |
| position | string? | |
| eligibilityStatus | enum | `ACTIVE`, `TRANSFERRED`, `GRADUATED`, `EXHAUSTED` |
| notes | string? | Internal notes |
| createdById | FK → User | |
| createdAt | DateTime | |
| updatedAt | DateTime | |

---

### SchoolHistory
**Table:** `school_histories`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| athleteId | FK → Athlete | |
| orgId | FK → Organization | Tenant scope |
| institution | string | |
| startDate | DateTime | |
| endDate | DateTime? | Null if current |
| transferType | enum? | `PORTAL`, `GRADUATE`, `MEDICAL` |
| notes | string? | |

---

### AthleteAdvisor / AthleteGuardian
**Tables:** `athlete_advisors`, `athlete_guardians`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| athleteId | FK → Athlete | |
| orgId | FK → Organization | |
| userId | FK → User | Existing user in org |
| name | string | Display name (may differ from User.name) |
| relationship | string | e.g. "Primary Agent", "Parent" |
| contactEmail | string? | |
| contactPhone | string? | |

---

### Deal
**Table:** `deals`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | Tenant scope |
| athleteId | FK → Athlete | |
| title | string | Short label for the deal |
| category | enum | `ENDORSEMENT`, `APPEARANCE`, `SOCIAL_MEDIA`, `LICENSING`, `ASSOCIATED_ENTITY`, `OTHER` |
| counterpartyName | string | |
| counterpartyType | string? | |
| compensationValue | Decimal? | |
| compensationStructure | enum? | `FLAT_FEE`, `ROYALTY`, `EQUITY`, `IN_KIND`, `HYBRID` |
| startDate | DateTime? | |
| endDate | DateTime? | |
| status | enum | `DRAFT`, `REVIEW`, `NEEDS_INFO`, `READY`, `SUBMITTED`, `REVISED`, `CLOSED` |
| sourceTag | enum | `EMAIL`, `DM`, `INTAKE_FORM`, `DOCUMENT_UPLOAD`, `MANUAL` |
| currentRevisionId | FK → DealRevision? | Pointer to the active revision |
| assignedReviewerId | FK → User? | |
| dueDate | DateTime? | |
| createdById | FK → User | |
| createdAt | DateTime | |
| updatedAt | DateTime | |

---

### DealRevision
**Table:** `deal_revisions`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| dealId | FK → Deal | |
| orgId | FK → Organization | |
| revisionNumber | int | Auto-incremented per deal |
| snapshotJson | JSON | Full serialized deal field snapshot at this revision |
| changedById | FK → User | |
| changeNote | string? | |
| createdAt | DateTime | |

Revisions are append-only. The current state lives on `Deal`; `DealRevision` preserves history.

---

### Deliverable
**Table:** `deliverables`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| dealId | FK → Deal | |
| orgId | FK → Organization | |
| type | string | e.g. "Social Post", "Appearance", "Content" |
| dueDate | DateTime? | |
| completionState | enum | `PENDING`, `COMPLETE`, `WAIVED` |
| evidenceDocumentId | FK → Document? | |

---

### Document
**Table:** `documents`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | Tenant scope |
| filename | string | Original filename |
| mimeType | string | |
| sizeBytes | int | |
| storagePath | string | S3 key — never exposed to client |
| linkedEntityType | enum | `ATHLETE`, `DEAL`, `PACKET` |
| linkedEntityId | string | FK polymorphic |
| uploadedById | FK → User | |
| extractionStatus | enum | `PENDING`, `PROCESSING`, `DONE`, `FAILED` |
| aiExtracted | bool | True if AI wrote fields from this document |
| createdAt | DateTime | |

---

### DealDocument
**Table:** `deal_documents`

Junction between `Deal` and `Document`.

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| dealId | FK → Deal | |
| documentId | FK → Document | |
| orgId | FK → Organization | |
| addedById | FK → User | |
| createdAt | DateTime | |

---

### RiskIssue
**Table:** `risk_issues`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| dealId | FK → Deal | |
| orgId | FK → Organization | |
| type | string | e.g. "MISSING_BUSINESS_PURPOSE", "INCOMPLETE_DELIVERABLE" |
| severity | enum | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |
| status | enum | `OPEN`, `NEEDS_REVIEW`, `RESOLVED`, `DISMISSED` |
| reviewerId | FK → User? | |
| note | string? | Reviewer's next-step instructions |
| resolutionNote | string? | |
| aiGenerated | bool | True if flagged by AI |
| sourceSnippet | string? | Quoted text or extracted field citation (required if aiGenerated) |
| createdAt | DateTime | |
| updatedAt | DateTime | |

---

### Packet
**Table:** `packets`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| dealId | FK → Deal | |
| orgId | FK → Organization | |
| version | int | Auto-incremented per deal |
| generatedSummary | string? | AI-drafted or manually edited |
| summaryAiGenerated | bool | |
| summarySourceSnippets | JSON? | Array of source citations |
| includedDocumentIds | JSON | Array of Document IDs at generation time |
| exportArtifactId | FK → ExportArtifact? | |
| generatedById | FK → User | |
| createdAt | DateTime | |

---

### ExportArtifact
**Table:** `export_artifacts`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | |
| type | enum | `PACKET_PDF`, `AUDIT_CSV`, `RECORD_CSV` |
| status | enum | `QUEUED`, `PROCESSING`, `READY`, `FAILED` |
| storagePath | string? | S3 key — set when ready |
| requestedById | FK → User | |
| linkedEntityType | string? | |
| linkedEntityId | string? | |
| createdAt | DateTime | |
| completedAt | DateTime? | |

---

### Task
**Table:** `tasks`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | |
| title | string | |
| description | string? | |
| assigneeUserId | FK → User? | |
| linkedEntityType | string? | |
| linkedEntityId | string? | |
| status | enum | `PENDING`, `COMPLETE` |
| dueDate | DateTime? | |
| createdById | FK → User | |
| createdAt | DateTime | |
| completedAt | DateTime? | |

---

### TimelineEvent
**Table:** `timeline_events`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | |
| athleteId | FK → Athlete | |
| dealId | FK → Deal? | |
| eventType | enum | `RECRUITING_CONTACT`, `SCHOOL_ENROLLMENT`, `TRANSFER_INITIATED`, `TRANSFER_COMPLETED`, `DEAL_OPENED`, `DEAL_SUBMITTED`, `DEAL_REVISED`, `DEAL_CLOSED`, `COMMUNICATION_LOGGED`, `NOTE` |
| note | string? | |
| actorUserId | FK → User? | |
| occurredAt | DateTime | |
| createdAt | DateTime | |

Timeline events are append-only — no update or delete.

---

### AuditEvent
**Table:** `audit_events`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | Tenant scope |
| action | string | e.g. `deal.status.transitioned`, `document.uploaded` |
| entityType | string | e.g. `Deal`, `Document` |
| entityId | string | |
| actorUserId | FK → User? | Null for system/worker actions |
| before | JSON? | Serialized prior state |
| after | JSON? | Serialized new state |
| metadata | JSON? | Additional context |
| createdAt | DateTime | |

Audit events are append-only — no update or delete at the application layer.

---

### Notification
**Table:** `notifications`

| Field | Type | Notes |
|---|---|---|
| id | cuid | |
| orgId | FK → Organization | |
| recipientUserId | FK → User | |
| type | string | e.g. `deal.status.changed`, `task.assigned` |
| message | string | |
| read | bool | Default false |
| linkedEntityType | string? | |
| linkedEntityId | string? | |
| sentAt | DateTime? | Set when email dispatched |
| createdAt | DateTime | |

---

## Configurable Fields (Future)

These fields should remain extensible without schema changes:
- `Organization.notificationPrefs` — JSON, configurable per org
- `RiskIssue.type` — currently string; will move to a configurable rule table in P2 (FR-15)
- `Deliverable.type` — string for MVP; becomes a configurable template value in P2
- `Deal.category` — enum for MVP; may become org-configurable in P2

---

## Files To Touch When Implementing

| Purpose | Path |
|---|---|
| Schema definition | `prisma/schema.prisma` |
| Migrations | `prisma/migrations/<timestamp>_<name>/migration.sql` |
| Org queries | `src/modules/orgs/queries.ts` |
| Athlete queries | `src/modules/athletes/queries.ts` |
| Deal queries | `src/modules/deals/queries.ts` |
| Document queries | `src/modules/documents/queries.ts` |
| Risk queries | `src/modules/risk/queries.ts` |
| Packet queries | `src/modules/packets/queries.ts` |
| Audit queries | `src/modules/audit/queries.ts` |
| Integration tests | `tests/integration/<domain>/` |
| Prisma client singleton | `src/lib/db.ts` |

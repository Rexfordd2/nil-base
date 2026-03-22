Product requirements document
NIL Base PRD & MVP Build Spec
Advisor-side workflow system for deal intake, clearance prep, portable records, and human-in-the-loop intelligence
This PRD defines the minimum product needed to validate the repositioned NIL Base thesis: win the operator workflow before broadening into a larger data and platform business.

Core thesis
Own the transaction choke point, not the free athlete app layer. | Primary buyer
Reps, attorneys, collectives, and serious operator-led athlete groups. | Business model
Software-enabled service first; recurring workflow SaaS and data next.

Prepared March 2026
PRODUCT OVERVIEW
The product thesis in one sentence
NIL Base is a workflow system for representatives, attorneys, collectives, and athlete operators who need to collect deal terms, identify submission risk, prepare evidence packages, coordinate approvals, and maintain a portable record across recruiting, transfer, and school changes.

MVP principle
The MVP does not need a giant marketplace, a social feed, or a generic AI agent. It needs to complete one painful workflow end to end and get used every week by paying operators.

PROBLEM STATEMENT
What must be fixed
• Critical NIL workflows still break across DMs, email, PDFs, spreadsheets, and school-specific systems.
• Representatives and attorneys need a portable operating record that survives school changes and advisor changes.
• Associated-entity deals and other scrutinized deals require clean documentation, business-purpose logic, and quick revision cycles.
• Operators lose time because the same fields, documents, and explanations must be reconstructed repeatedly.
• Athletes and families lack visibility into status, obligations, and what happens next.
GOALS AND NON-GOALS
This keeps the product honest

Goals | Non-goals for MVP
Complete intake -> risk review -> packet prep -> approval tracking -> export workflow | Open marketplace for broad brand discovery
Create a portable athlete record tied to deals, obligations, and timeline events | Social community feed or athlete-content platform
Use AI only where it shortens operator work or improves accuracy | Standalone chatbot with no structured system of record
Support design partners in football / transfer / associated-entity scenarios first | All sports, all geographies, and every NIL use case on day one

TARGET USERS
Primary personas for the MVP

Persona | Core pain | Primary success metric
Representative / agency operator | Keeps deals, docs, deadlines, and athlete communication aligned | More deals processed per operator with fewer missing fields
Sports attorney | Needs clean evidence and revision history for higher-risk deals | Faster review-to-submission cycle
Collective or operator | Coordinates multiple parties and needs audit-ready records | Higher completion rate and lower admin time
Athlete / parent | Needs task visibility, approvals, and record continuity | Knows status, obligations, and next steps

JOBS TO BE DONE
If these jobs are not solved, the MVP failed
• When I receive a proposed NIL deal, I want to capture all terms once and reuse them everywhere else.
• When a deal may trigger extra scrutiny, I want the system to tell me what is missing before I submit it.
• When I need to explain business purpose and comparable logic, I want a draft evidence packet rather than a blank page.
• When a deal changes, I want a revision history and resubmission workflow without rebuilding the record.
• When an athlete transfers or changes schools, I want the commercial record to move with them.
MVP SCOPE
Modules required in version 1

Module | Scope in MVP | Why it exists
Organizations and roles | Multi-tenant orgs, role-based access, athlete-linked users | Separate advisor, athlete, and reviewer permissions
Athlete record | Profile, school history, sport, reps, guardians, notes, files | Creates the portable system of record
Deal intake | Counterparties, compensation, deliverables, timelines, documents, source tags | Normalizes the transaction intake
Risk review | Missing-field checks, rule flags, issue status, reviewer notes | Moves risk detection earlier
Packet builder | Summary, evidence checklist, exports, revision package | Turns the record into a submission-ready artifact
Workflow + tasks | Status stages, owners, due dates, approvals, alerts | Ensures weekly operational use
Timeline log | Recruiting, transfer, deal, and communication events | Gives historical continuity
AI copilot | Clause extraction, summary drafting, red-flag suggestions | Cuts manual work without becoming the product

FUNCTIONAL REQUIREMENTS
Prioritized requirements for the first build

ID | Requirement | Priority
FR-01 | User can create organizations and invite teammates with role-based permissions. | P0
FR-02 | User can create an athlete record and attach advisors, parents/guardians, schools, and notes. | P0
FR-03 | User can open a deal intake form with structured fields for counterparty, type, value, deliverables, dates, and documents. | P0
FR-04 | System stores document uploads and links them to a deal and athlete record. | P0
FR-05 | System runs completeness checks and flags missing required information. | P0
FR-06 | Reviewer can add manual risk notes, severity, and next-step instructions. | P0
FR-07 | System generates a packet summary with all deal fields, attached files, and issue list. | P0
FR-08 | User can move a deal through workflow stages: Draft, Review, Needs Info, Ready, Submitted, Revised, Closed. | P0
FR-09 | System maintains a revision history on each deal and records who changed what and when. | P0
FR-10 | Athlete-facing user can see tasks, upload missing items, and approve actions. | P1
FR-11 | System stores timeline events for recruiting, transfer, and deal activities. | P1
FR-12 | AI service extracts high-level clauses and key terms from uploaded contracts or briefs. | P1
FR-13 | AI service drafts a packet summary and suggested questions for incomplete submissions. | P1
FR-14 | User can export records to PDF/CSV and generate a clean audit trail. | P1
FR-15 | Admin can configure rule flags, issue types, and workflow templates without code. | P2

NON-FUNCTIONAL REQUIREMENTS
The product has to be trusted, not merely used
• Security: role-based access control, encrypted storage for sensitive files, and environment-level secrets management.
• Auditability: immutable event log for status changes, file uploads, comments, and revisions.
• Availability: target 99.5% uptime for MVP infrastructure with graceful degradation on AI-related features.
• Latency: standard record load under 500 ms for typical pages; document processing can be asynchronous.
• Explainability: AI outputs must show source snippets or extracted fields rather than unsupported assertions.
• Data portability: athlete record and deal history must export cleanly in standard formats.
AI IMPLEMENTATION APPROACH
How to avoid becoming another failed AI wrapper
The MIT NANDA report found that 95% of organizations in its sample were getting zero return from GenAI efforts and that task-specific tools were rarely deployed unless they learned from context and fit real workflows.[1] NIL Base should take that warning seriously.

Principle | Implementation rule
Structured context first | Prompting must pull from the deal record, athlete record, timeline, and uploaded document metadata before any generation occurs.
Human-in-the-loop | No risk flag is final until a human reviewer accepts, downgrades, or dismisses it.
Feedback capture | Reviewer actions should feed labeled examples for future prompt and rule tuning.
Deterministic fallbacks | If extraction fails, the workflow stays operable through manual field entry.
Workflow placement | AI appears inside intake, review, and packet generation, not as a floating universal chat surface.

SYSTEM ARCHITECTURE
Practical architecture for a 90-day build

Layer | Recommended approach
Frontend | React or Next.js web app with responsive athlete portal views
Backend API | TypeScript or Python API with multi-tenant org logic and workflow services
Primary database | Postgres for transactional records and audit logs
Object storage | S3-compatible bucket for documents and generated packet artifacts
Async jobs | Queue for OCR/extraction, AI summarization, notifications, and export jobs
Search / context | Metadata index plus vector store for document retrieval only where it materially helps review
Auth | Managed auth with MFA for operator roles
Observability | Error tracking, audit event store, prompt logs, and KPI instrumentation

CORE DATA MODEL
The entities that make the product coherent

Entity | Key fields
Organization | type, billing plan, users, templates, notification settings
User | role, org membership, linked athlete/advisor identities, MFA status
Athlete | personal profile, sport, school history, advisors, guardians, notes
Deal | counterparty, category, amount, compensation structure, dates, status, source
Deliverable | type, due date, completion state, evidence file
Risk issue | type, severity, status, reviewer, resolution note
Document | file path, uploaded by, extraction status, linked entity
Packet | version, generated summary, included documents, export artifact
Timeline event | event type, timestamp, actor, linked athlete/deal
Audit event | action, before/after state, user, timestamp

USER JOURNEYS
The MVP should feel crisp on three core flows

Flow | Critical steps
New deal intake | Create athlete -> open deal -> enter terms -> upload docs -> run completeness check -> assign reviewer
Review and packet prep | Reviewer opens flagged deal -> resolves issues -> generates packet -> athlete supplies missing items -> mark Ready
Revision cycle | Submitted deal needs changes -> duplicate version -> preserve prior record -> track new notes -> regenerate packet -> close or archive

BUILD PLAN
90-day delivery sequence

Sprint window | Build focus | Done means
Days 1-30 | Org/auth, athlete record, deal intake, file upload, status workflow | Design partner can create records and manage a real deal manually
Days 31-60 | Risk issues, packet builder, exports, athlete portal, notifications | End-to-end workflow runs without spreadsheet dependency
Days 61-90 | AI extraction/summaries, audit logging, analytics, template config, QA hardening | Pilot users save time and return weekly

SUCCESS METRICS
How the MVP earns the right to exist
• Weekly active operator organizations
• Time from initial deal intake to review-ready packet
• Percentage of deals with complete required fields at first reviewer touch
• Number of revisions handled inside the product rather than outside it
• Average documents or messages saved per deal compared with the prior manual workflow
• Design-partner willingness to pay without founder hand-holding
OUT OF SCOPE
Things that should wait until the wedge is proven
• Broad brand marketplace and discovery network
• Native payments or escrow rails
• Consumer social graph, content feed, or creator studio
• Full mobile apps before weekly web usage is established
• Advanced analytics products that require a deeper proprietary dataset
SOURCES
Selected external references used in the context section

Ref | Source | URL
[1] | MIT NANDA, State of AI in Business 2025 | https://mlq.ai/media/quarterly_decks/v0.1_State_of_AI_in_Business_2025_Report.pdf
[2] | NCAA consent judgment on NIL opportunities for prospective and transferring student-athletes | https://www.ncaa.org/news/2025/3/26/media-center-consent-judgment-on-name-image-and-likeness-opportunities.aspx
[3] | NCAA Q&A on House settlement implementation (July 2025) | https://ncaaorg.s3.amazonaws.com/governance/d1/legislation/2024-25/July2025D1Gov_PhaseFourSetQuestionandAnswer.pdf
[4] | College Sports Commission factsheet | https://assets.tina.io/29b83311-e587-42b1-861e-87ebde9aa253/College%20Sports%20Commission%20Factsheet.pdf
[5] | College Sports Commission NIL Deal Flow Report (Jan. 12, 2026) | https://assets.tina.io/29b83311-e587-42b1-861e-87ebde9aa253/NIL%20Deal%20Flow%20Report%20-%201.12.26.pdf
[6] | Teamworks collegiate sports overview | https://teamworks.com/collegiate-sports/
[7] | Teamworks acquires Basepath | https://teamworks.com/blog/teamworks-acquires-basepath/
[8] | Opendorse home page | https://biz.opendorse.com/home/
[9] | Opendorse education reach and impact report page | https://biz.opendorse.com/blog/education-reach-and-impact-report/
[10] | NCAA selects Teamworks to provide NIL services | https://www.ncaa.org/news/2024/4/25/media-center-ncaa-selects-teamworks-to-provide-nil-services
[11] | NCAA Division I athletics finances report (Dec. 2025) | https://ncaaorg.s3.amazonaws.com/research/Finances/2025D1RES_DI-RevExpReport_Final.pdf

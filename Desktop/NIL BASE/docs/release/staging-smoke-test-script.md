# Staging Smoke Test Script

**Purpose:** Prove that staging is operationally healthy before directing design-partner pilot traffic.  
**Run against:** Railway staging environment only — never run with real athlete data.  
**Prerequisites:** A test Clerk account with OWNER role in a dedicated test org; the test org must be empty of real records.  
**Required to pass:** All steps below must produce the exact expected output. Any deviation is a FAIL and blocks pilot go-live.  
**Evidence required:** For each section, capture the log output or screenshot listed. Record every step result as PASS or FAIL in the result block at the bottom of this file.

---

## 0. Pre-smoke Setup

### 0.1 Obtain a staging URL

```
STAGING_URL=https://<your-railway-web-service-url>
```

Replace `<your-railway-web-service-url>` with the Railway-assigned hostname for the web service. You will use this variable in every `curl` command below.

### 0.2 Confirm Railway services are running

Open the Railway dashboard. Verify:

- Web service: status is **Deployed**, no crash loop.
- Worker service: status is **Deployed**, no crash loop.
- Postgres service: status is **Running**.

If any service shows a crash or restart loop, stop here and investigate logs before proceeding.

### 0.3 Confirm test Clerk account exists

You need two Clerk accounts for this test:

| Account | Role | Purpose |
|---|---|---|
| `test-owner@example.com` | OWNER | Operator side: all admin and advisory flows |
| `test-athlete@example.com` | ATHLETE | Portal side: task/upload flows |

Both accounts must already exist in Clerk and be members of the **same** test org. The athlete account must be linked to an athlete record in that org (set `portalUserId` on the athlete record).

---

## 1. Pre-flight Checks (Run Before Any Browser Flow)

### 1.1 Health check

```bash
curl -s "$STAGING_URL/api/health"
```

**Expected output:**
```json
{"status":"ok","db":"up","timestamp":"<ISO-8601-timestamp>"}
```

HTTP status code must be `200`.

**Evidence to capture:** Full JSON response including timestamp.  
**Failure condition:** Any response other than `200` with `status: "ok"` and `db: "up"` means the process is unhealthy or the DB is down. Do not proceed.

### 1.2 Web startup log

In the Railway web service log view, search for the startup line:

```
[startup] Deployment readiness check passed.
```

**Expected:** This line appears within the first 10 log lines after the last deploy.  
**Failure condition:** If the line is absent or replaced by `Deployment readiness check FAILED`, the process started with missing env vars. Inspect the `Missing:` lines that follow and set the missing vars.

### 1.3 Worker startup log

In the Railway worker service log view, search for:

```
[worker] pg-boss started
[worker] handlers registered — waiting for jobs
```

**Expected:** Both lines appear, no `[env-check]` failure lines before them.  
**Failure condition:** If `[env-check] Worker environment check failed` appears, the worker started without critical env vars. The worker process will have exited with code 1.

### 1.4 Migration status

From a machine with access to `DATABASE_URL` for the staging Postgres service:

```bash
DATABASE_URL="<staging-DATABASE_URL>" npx prisma migrate status
```

**Expected output:**
```
The following migration(s) have been applied:

20260318000001_add_org_onboarding_foundation
20260321000001_expand_packet_builder_mvp
20260322000001_add_exports_and_portal_tasks
20260322120000_add_ai_support
20260323000001_add_analytics_and_org_config
```

No `unapplied` or `failed` migrations should appear.

**Evidence to capture:** Full output of `prisma migrate status`.  
**Failure condition:** Any unapplied migration means the release command did not run. Apply it before proceeding.

---

## 2. Operator Flow

All steps in this section are executed as `test-owner@example.com` (OWNER role).

### 2.1 Authentication

1. Navigate to `$STAGING_URL/` in a browser.
2. You should be redirected to the Clerk sign-in page.
3. Sign in with `test-owner@example.com`.
4. After sign-in, select the test org from the org selector.

**Expected:** Dashboard loads at `$STAGING_URL/dashboard` with the test org name visible and the correct role.  
**Evidence to capture:** Screenshot of the dashboard header showing org name and user email.

### 2.2 Athlete creation and edit

1. Navigate to `$STAGING_URL/dashboard/athletes`.
2. Click **New Athlete** (or equivalent).
3. Fill in: First Name = `Smoke`, Last Name = `Test`, Sport = `Football`, Eligibility = `ACTIVE`.
4. Save.

**Expected:** Athlete record `Smoke Test` appears in the athlete list.

5. Open the athlete record.

**Expected:** All fields entered in step 3 are visible. No error or blank sections.

**Evidence to capture:** Screenshot of the athlete detail page showing the record.

### 2.3 Deal creation and edit

1. From the athlete record for `Smoke Test`, click **New Deal** (or equivalent).
2. Fill in: Title = `Smoke Deal`, Category = `ENDORSEMENT`, Counterparty = `Test Brand`.
3. Save.

**Expected:** Deal appears in the athlete's deal list. Status is `DRAFT`.

4. Open the deal.
5. Verify the activity timeline shows a `DEAL OPENED` event.

**Evidence to capture:** Screenshot of the deal detail page showing `DRAFT` status and the timeline event.

### 2.4 Document upload

1. From the deal detail page for `Smoke Deal`, upload a test PDF document (any small PDF file).

**Expected:** Document appears in the documents panel linked to the deal. No upload error.

**Evidence to capture:** Screenshot of the document list showing the uploaded file.

### 2.5 Review assignment and issue resolution

1. Assign `test-owner@example.com` as the reviewer for `Smoke Deal`.

**Expected:** Deal shows the reviewer assignment. An audit event should be emitted (check the deal timeline for `REVIEWER_ASSIGNED` event or equivalent).

2. Navigate to `$STAGING_URL/dashboard/notifications`.

**Expected:** A notification for the reviewer assignment is visible and marked unread.

3. Mark the notification as read.

**Expected:** Notification is no longer shown as unread. Header notification count decrements.

4. Return to the deal. Add a risk issue: Type = any, Severity = `HIGH`, Note = `Smoke test issue`.

**Expected:** Issue appears in the risk issues panel with status `OPEN`.

5. Transition the deal status to `REVIEW`.

**Expected:** Deal status changes to `REVIEW`. Timeline shows the transition event.

6. Attempt to transition the deal to `READY` while the HIGH issue is OPEN.

**Expected:** Transition is **blocked** — error message indicates open risk issue prevents `READY` transition.

7. Resolve the risk issue: click Resolve, add resolution note = `Resolved in smoke test`.

**Expected:** Issue status changes to `RESOLVED`.

8. Now transition the deal to `READY`.

**Expected:** Transition succeeds. Deal status is `READY`.

**Evidence to capture:** Screenshot of deal at `READY` status with resolved issue visible.

### 2.6 Packet generation

1. From the deal detail page for `Smoke Deal` (at `READY` status), navigate to the packet page.
2. Click **Generate Packet** (or equivalent).

**Expected:** Packet is generated. A `PACKET GENERATED` timeline event appears on the deal page. Packet version is `1`.

**Evidence to capture:** Screenshot of the packet page showing version 1 and the generated timestamp.

### 2.7 Export generation

**Packet export (JSON data file):**

1. From the packet page, click **Export Packet** (or equivalent).

**Expected:**
- Export artifact is created with status `READY`.
- A download link is available.
- Clicking the download link downloads a file named `packet-data-export-v1-<packet-id>.json`.
- The downloaded file is valid JSON (open it and confirm it is not empty and contains `packet` and `deal` keys).

**Evidence to capture:** The downloaded filename and the top-level keys of the JSON file.

**Audit CSV export:**

2. Navigate to the exports section and request an **Audit CSV** export for the org.

**Expected:**
- Export artifact is created with status `READY`.
- Download delivers a `.csv` file with header `id,action,entityType,entityId,actorUserId,before,after,createdAt`.
- The CSV contains at least the `packet.export.requested` and `packet.export.generated` rows from the previous step.

**Evidence to capture:** First 3 rows of the CSV file.

### 2.8 Export download hardening check

From a terminal (not the browser):

```bash
# Step 1: Attempt a path-traversal exportId — must NOT hit the DB, must return a validation error.
# Replace <org-id> with a real org ID from the test org.
curl -s -X POST "$STAGING_URL/api/exports/download" \
  -H "Content-Type: application/json" \
  -d '{"orgId":"<org-id>","exportId":"../../etc/passwd"}'
```

**Expected:** Response body contains a validation error. HTTP status is 4xx. The response does NOT contain any database row data.

**Evidence to capture:** Full curl response.

---

## 3. Athlete Portal Flow

All steps in this section are executed as `test-athlete@example.com` (ATHLETE role).

### 3.1 Portal authentication

1. Sign out of the operator account.
2. Sign in as `test-athlete@example.com`.
3. Navigate to `$STAGING_URL/portal?orgId=<test-org-id>`.

Replace `<test-org-id>` with the UUID of the test org (visible in the URL on the operator dashboard).

**Expected:** The portal landing page shows the athlete name (`Smoke Test`) and pending task count.

**Evidence to capture:** Screenshot of the portal landing page.

### 3.2 Portal task interaction

For this section, an operator must first have created at least one portal task for `Smoke Test` against `Smoke Deal`. Create a task with type = `MISSING_EVIDENCE`, title = `Smoke task`, before signing in as the athlete.

1. Navigate to `$STAGING_URL/portal` (or `/portal/tasks`).
2. Confirm pending tasks are listed.
3. Open `Smoke task`.
4. Submit evidence: upload a test file or enter text.

**Expected:** Task status changes to `SUBMITTED` (or equivalent).

5. On the operator dashboard, confirm a notification is visible indicating the athlete submitted evidence.

**Evidence to capture:** Screenshot of the task status in the portal.

### 3.3 Portal notification banner

1. If the athlete has unread notifications, the portal landing page should show a notification banner.

**Expected:** Banner count matches the number of unread notifications.

**Evidence to capture:** Screenshot or note if no unread notifications exist (acceptable).

---

## 4. Cross-Org Isolation Check

This check requires two Clerk accounts in **different** orgs. If only one test org exists, skip to 4.2 and use a fabricated UUID.

### 4.1 Org A cannot see Org B records

1. Sign in as `test-owner@example.com` (Org A).
2. Note the UUID of any athlete in Org A from the URL (`/dashboard/athletes/<uuid>`).
3. If you have a second org (Org B), sign in as an Org B user.
4. Manually navigate to `$STAGING_URL/dashboard/athletes/<org-a-athlete-uuid>`.

**Expected:** Response is a 404 or 403 page. No athlete data from Org A is visible.

### 4.2 Direct URL attack

1. While signed in as the Org A test owner, navigate to:
   ```
   $STAGING_URL/dashboard/athletes/00000000-0000-0000-0000-000000000001
   ```
   (a UUID that does not belong to the test org)

**Expected:** 404 or not found page. No error stack trace visible to the user.

**Evidence to capture:** Screenshot of the resulting page.

---

## 5. AI Extraction Fallback Check

This check verifies the workflow is not blocked when AI fails. If `OPENAI_API_KEY` and `ANTHROPIC_API_KEY` are both unset in the worker service, skip to 5.2.

### 5.1 AI key present — extraction job runs

1. Upload a document to a deal.
2. In the Railway worker logs, look for:
   ```
   [worker] processing document.extract job <id>
   ```
3. After the job completes, check the document record: `extractionStatus` should be `DONE` or `FAILED`.

**Expected:** If the AI key is valid, `DONE`. If the AI provider returns an error, `FAILED`. Either way, the deal workflow continues normally.

**Evidence to capture:** Log line showing job processing and the final `extractionStatus` value.

### 5.2 AI key absent — worker still processes non-AI jobs

1. In the Railway worker service logs, confirm:
   ```
   [env-check] Worker warnings: [ai] No AI provider key found
   ```
   appears at startup, but `[worker] handlers registered — waiting for jobs` also appears.

**Expected:** Worker is running and can process any non-AI jobs even without AI keys.

**Evidence to capture:** Log screenshot showing both the warning and the handlers-registered line.

---

## 6. Admin Configuration Smoke Test

Run as `test-owner@example.com` (OWNER role required).

These steps require calling server actions. If the dashboard has an Admin Settings UI for org config, use it. If not, use the server action directly from the Next.js API layer.

1. Confirm org config returns system defaults for the fresh test org:
   - `blockReadyOnAnyOpenIssue` should default to `true`.
   - This can be observed indirectly: if a deal has an open issue and the `READY` transition was blocked in section 2.5, the default is active.

2. Attempt to change a review rule (e.g., disable blocking):
   - If a settings UI exists, change `blockReadyOnAnyOpenIssue` to `false` and save.
   - Confirm an `org.config.review_rules.updated` audit event is emitted in the audit log.

3. Confirm a REVIEWER role user cannot change org config:
   - Invite a REVIEWER-role account to the test org (if not already present).
   - Sign in as the REVIEWER.
   - Attempt to access org config settings.
   - **Expected:** 403 Forbidden or settings page is hidden.

**Evidence to capture:** Audit log row for `org.config.review_rules.updated` (if step 2 was performed).

---

## 7. Worker Startup Check Summary

Open the Railway worker service logs. Confirm all of the following:

```
[worker] starting pg-boss...
[worker] pg-boss started
[worker] handlers registered — waiting for jobs
```

Confirm no `[env-check] Worker environment check failed` lines are present.

If `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` is set, confirm no AI key warnings appear:

```
[env-check] Worker warnings: [ai] No AI provider key found...
```

(This warning line means AI jobs will fail at runtime — set the key before enabling AI features.)

**Evidence to capture:** Screenshot of the worker startup log section.

---

## 8. Post-Smoke Result Capture

Record every section result below. Sign and attach this completed block to the deploy log entry.

```
Deploy git SHA: <paste git SHA here>
Deploy date: <YYYY-MM-DD>
Staging URL: <URL>
Executed by: <name>

Pre-flight: health check ................... PASS / FAIL
Pre-flight: web startup log ................ PASS / FAIL
Pre-flight: worker startup log ............. PASS / FAIL
Pre-flight: migration status ............... PASS / FAIL

Operator: authentication ................... PASS / FAIL
Operator: athlete creation/edit ............ PASS / FAIL
Operator: deal creation/edit ............... PASS / FAIL
Operator: document upload .................. PASS / FAIL
Operator: review assignment ................ PASS / FAIL
Operator: notification visible ............. PASS / FAIL
Operator: issue creation + resolve ......... PASS / FAIL
Operator: issue blocking enforced .......... PASS / FAIL
Operator: packet generation ................ PASS / FAIL
Operator: packet export (JSON) ............. PASS / FAIL
Operator: audit CSV export ................. PASS / FAIL
Operator: export download hardening ........ PASS / FAIL

Portal: authentication ..................... PASS / FAIL
Portal: task listing ....................... PASS / FAIL
Portal: task submission .................... PASS / FAIL
Portal: notification banner ................ PASS / FAIL

Cross-org isolation ........................ PASS / FAIL
AI extraction fallback ..................... PASS / FAIL / SKIPPED
Admin config (if UI exists) ............... PASS / FAIL / SKIPPED
Worker startup check ....................... PASS / FAIL

Overall: STABLE / NOT STABLE
Signed off by: <name>
```

**Do not mark overall STABLE if any section is FAIL.**

---

*All UNVERIFIED items in `docs/release/pilot-readiness-report.md` must be converted to PASS or FAIL through execution of this script before pilot go-live.*

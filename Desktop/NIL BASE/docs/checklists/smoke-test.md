# Smoke Test Checklist

Run this checklist against a deployed environment after every production deploy. Use a test organization with test data — do not use live athlete records for smoke testing.

---

## Operator flow

### Authentication
- [ ] Sign in with a valid Clerk account.
- [ ] Org selection page loads and shows the test org.
- [ ] Dashboard loads with correct org name and role.

### Athlete management
- [ ] Navigate to `/dashboard/athletes`.
- [ ] Create a new athlete record — confirm it appears in the list.
- [ ] Open the athlete record — confirm all fields are visible.

### Deal intake
- [ ] From the athlete record, create a new deal with category `ENDORSEMENT`.
- [ ] Confirm the deal appears in the athlete's deal list.
- [ ] Open the deal — confirm status is `DRAFT`.
- [ ] Confirm the activity timeline shows a `DEAL OPENED` event.

### Review workflow
- [ ] Assign a reviewer to the deal — confirm a `REVIEWER_ASSIGNED` notification is emitted.
- [ ] Add a risk issue — confirm it appears in the risk issues panel.
- [ ] Resolve the risk issue — confirm status updates to `RESOLVED`.
- [ ] Transition the deal to `REVIEW` — confirm timeline event appears.

### Notifications
- [ ] Navigate to `/dashboard/notifications`.
- [ ] Confirm the reviewer assignment notification is visible and unread.
- [ ] Mark the notification as read — confirm it no longer shows as unread.
- [ ] Confirm the header notification count updates on page refresh.

### Packet generation
- [ ] Navigate to the deal packet page.
- [ ] Generate a packet (if deal is sufficiently complete).
- [ ] Confirm a `PACKET GENERATED` timeline event appears on the deal page.

---

## Athlete portal flow

### Authentication
- [ ] Sign in with a Clerk account linked to an athlete record.
- [ ] Navigate to `/portal?orgId=<test-org-id>`.
- [ ] Confirm the athlete name and pending task count are visible.

### Task interaction
- [ ] Navigate to `/portal/tasks`.
- [ ] Confirm pending tasks are listed.
- [ ] Open a task and submit evidence (upload or text).
- [ ] Confirm the task status updates to `SUBMITTED`.
- [ ] Confirm a notification is visible for the submitting action (operator side).

### Notification banner
- [ ] If the athlete has unread notifications, confirm the banner is visible on `/portal`.
- [ ] Confirm the banner count matches the number of unread notifications.

---

## Cross-org isolation check

- [ ] Sign in as a user in Org A — confirm no Org B athletes, deals, or notifications are visible.
- [ ] Directly navigate to a URL containing an Org B entity ID — confirm `403` or `not found` response.

---

## Admin configuration smoke test (org:manage role required)

Run as an OWNER of the test org. Use the Admin Settings UI in the dashboard if it exists.
If no UI is present for org config in this build, mark these steps as SKIPPED and verify
org-isolation only (the last two bullets below).

- [ ] Navigate to org settings (Admin Settings or equivalent). Confirm review rules default shows `blockReadyOnAnyOpenIssue: true` (observed indirectly: blocking behavior confirmed in the review workflow section above).
- [ ] If the UI allows it, change `blockReadyOnAnyOpenIssue` to `false` and save. Confirm the value is persisted on page reload.
- [ ] After the change, confirm an `org.config.review_rules.updated` audit event appears in the audit log with the correct `organizationId` and before/after snapshot.
- [ ] Sign in as a REVIEWER and attempt to access org config settings — confirm the settings are inaccessible or return `403 Forbidden`.
- [ ] If a second org exists: confirm Org B's config is unaffected by Org A's changes (navigate to Org B as an Org B owner and verify its review rules are still at defaults).

---

## Analytics sanity check (org:manage role required)

These steps verify analytics writes are working. Verify via direct DB inspection (Railway Postgres → `deal_metric_events` table) or the analytics UI if one exists. If neither is available, mark as SKIPPED and note it as UNVERIFIED.

- [ ] Create a test deal and advance it to DRAFT → REVIEW → READY (if not already done in the review workflow section above).
- [ ] Confirm `deal_metric_events` table contains rows with `eventType` = `INTAKE_STARTED`, `REVIEWER_FIRST_TOUCHED`, and `DEAL_REACHED_READY` for the test deal. (Query: `SELECT event_type FROM deal_metric_events WHERE deal_id = '<deal-id>'`)
- [ ] Confirm `weeklyActiveOrgs.activeOrgCount` is ≥ 1 by calling `getOrgMetricsSnapshot` via the analytics UI or a server action test. This requires `org:manage` role — confirm access is denied for REVIEWER role accounts.

---

## Export download hardening check

- [ ] Attempt to call `getExportDownloadUrl` with a non-UUID string (`../../etc/passwd`) — confirm `ValidationError` is returned, not a DB error.
- [ ] Attempt to call `getExportDownloadUrl` with a valid UUID that belongs to another org — confirm `NotFoundError`.

---

## Worker startup check

- [ ] Check Railway worker logs for `[env-check]` lines at startup.
- [ ] Confirm no `missing` items in the worker env-check output.
- [ ] If `OPENAI_API_KEY` is set, confirm no AI key warnings appear.

---

## Health check

- [ ] `GET /api/health` returns HTTP 200 with `{"status":"ok","db":"up","timestamp":"..."}`.
- [ ] Web process logs show `[startup] Deployment readiness check passed.` at startup.

---

## Post-smoke result capture

Record the result of every section above as PASS or FAIL in the deploy log entry for this
release. Use the format below. Any FAIL must be resolved before the deploy is marked stable.

```
Deploy: <git-sha> — <YYYY-MM-DD>

Authentication ........... PASS / FAIL
Athlete management ....... PASS / FAIL
Deal intake .............. PASS / FAIL
Review workflow .......... PASS / FAIL
Notifications ............ PASS / FAIL
Packet generation ........ PASS / FAIL
Athlete portal — auth .... PASS / FAIL
Athlete portal — tasks ... PASS / FAIL
Notification banner ...... PASS / FAIL
Cross-org isolation ...... PASS / FAIL
Admin config ............. PASS / FAIL
Analytics sanity ......... PASS / FAIL
Export download hardening  PASS / FAIL
Worker startup ........... PASS / FAIL
Health check ............. PASS / FAIL

Overall: STABLE / NOT STABLE
Signed off by: <name>
```

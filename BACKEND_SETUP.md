# Trainluna Backend Setup

## 1. Create Supabase project

1. Create a project at https://supabase.com.
2. Open **Project Settings > API**.
3. Copy the project URL and the publishable/anon key.
4. Open the Supabase SQL editor and run:

```text
supabase/migrations/202609230001_connectfy_schema.sql
```

The migration creates profiles, projects, applications, submissions, attachments, notifications, wallet transactions, payout requests, an auth profile trigger, and row-level security policies.

Run these after the first migration:

- `supabase/migrations/202609230002_project_seed_key.sql` adds the unique key needed for repeatable project seeding.
- `supabase/migrations/202609230003_connectfy_owner_admin.sql` marks the single demo owner account as the admin project owner.

Run each not-yet-applied migration in `supabase/migrations/` in filename order in the Supabase SQL Editor; do not rerun migrations already applied. In particular, admin role management requires `supabase/migrations/202609240001_admin_invite_function.sql` and `supabase/migrations/202610030003_admin_dismissal_function.sql`. Tiered admin access requires `supabase/migrations/202610140001_tiered_admin_access.sql`; existing admins are retained as Super Admins, and new admin invitations can be assigned Super Admin, Project Manager, or Reviewer access. The migration restricts payroll and administrator management to Super Admins, while Project Managers can manage projects and invitations and all three tiers can review submissions. Apply `supabase/migrations/202610140002_project_manager_crm_read_access.sql` after the tiered admin migration to allow Project Managers to view CRM data read-only. Project Managers cannot synchronize CRM sheets, send CRM emails, manage administrators, or view full user records containing payout history. Direct project invitations for registered testers require `supabase/migrations/202610050001_admin_project_invitations.sql`; it also limits profile reads to the profile owner, admins, and clients managing that tester's project. Project-specific operations and payroll require `supabase/migrations/202610040004_project_scoped_operations_payroll.sql`, which creates per-project integrations, completion status and scheduled payroll, adds project ownership to email/onboarding records, and installs the project-scoped Applause status sync RPC. Also apply `supabase/migrations/202610040005_project_eligibility_snapshot_sync.sql` to enable atomic, project-scoped replacement of persisted eligibility-sheet snapshots. Earlier `202610040001` through `202610040003` migrations created the initial single-sheet completion view and sync repairs; the project-scoped migration replaces that sync flow. The guided workspace progress also requires `supabase/migrations/202610130001_project_step_progress.sql`. Reload the PostgREST schema cache after applying migrations.

Apply `supabase/migrations/202610270001_submission_payable_accruals.sql` after the base schema and tiered admin access migrations. It records one durable USD tester-payable accrual for each approved bug/task submission, backfills existing approved submissions idempotently, and exposes the entries to Super Admins in Payments & Schedules. These entries are accrued liabilities, not cash disbursements, and do not assign project expense or escrow treatment.

Apply `supabase/migrations/202610270002_referral_reward_payable_accruals.sql` after the ambassador referral and submission payable migrations. It records completed $5 ambassador referral credits as separate tester-payable accruals linked to their reward and wallet transaction, backfills existing completed referral credits idempotently, and includes them in the Super Admin finance view and combined payable total. Referral accruals are not cash disbursements; they remain separate from submission approval accruals.

Apply `supabase/migrations/202610200001_ambassador_referrals.sql` to enable unique tester referral links and the Trainluna Ambassadors dashboard. A referred tester is attributed at account creation; each approved task or bug submission by that tester atomically credits the referrer $5 in their wallet. The migration creates the referral and reward records, wallet credits, notification, and row-level security policies.

If `202610200001_ambassador_referrals.sql` has already been applied, also apply `supabase/migrations/202610200002_fix_ambassador_referral_names.sql` to correct existing referral display names and ensure future referrals show the newly registered tester's name. Apply `supabase/migrations/202610200003_fix_ambassador_payout_balance.sql` to fix payout requests failing because the referral-credit balance query referenced the wrong SQL alias.

Apply `supabase/migrations/202610220001_require_project_completion_before_next_application.sql` to prevent a tester from applying to another project until their current project has at least one current submission and every current submission is approved. Rejected or changes-requested submissions can be resubmitted; the original stays in review history, and only the latest linked submission counts toward completion. The database triggers enforce the same rule as the project board for direct API applications, validate resubmission links, and prevent testers from bypassing the lock by changing their application to rejected.

Apply `supabase/migrations/202610270004_admin_project_application_restriction.sql` after the project-application completion migration. It keeps the restriction enabled by default and adds a Super Admin control in **Project Operations → Application restriction** (also shown when no project is selected). Turning it off globally lets testers apply to another project without waiting for current submissions to be approved; turning it on restores the existing strict requirement. The database remains authoritative, and only Super Admins can change this setting.

Apply `supabase/migrations/202610220002_hr_employee_management.sql` after the base schema and tiered-admin access migrations to enable **HR Management**. Super Admins can link an existing Trainluna account to an employee profile and manage its job details, onboarding tasks, leave approvals, payroll records, and performance reviews. Project Managers and reviewers do not receive HR administration access. Employees receive a separate **Employee HR** area after a Super Admin links their account. Create the account through the normal sign-up flow first; it appears in the HR account selector after its first sign-in.

Apply `supabase/migrations/202610220013_hr_hourly_team_reports_and_adjustments.sql` after the HR employee management migration. Super Admins can view hourly staff time logs and pay adjustments by each employee's current pay period, correct completed time entries with an audit trail, and record signed pay additions or deductions. Adjustment records are immutable through the client and record the administrator, timestamp, and reason; these entries only track HR changes and do not send payments.

Apply `supabase/migrations/202610220004_hr_department_job_title_options.sql` after the HR employee management migration to enable configurable department and job title dropdowns. It seeds QA/Testing, Project Management, HR, Finance, Operations, Internal, QA Tester, Reviewer, Team Leader, Project Manager, Project Reviewer, Moderator, and HR Manager. Super Admins can add, rename, deactivate, and reactivate options in HR Management. Existing employee labels remain visible even if an option is deactivated.

Apply `supabase/migrations/202610220005_hr_job_title_platform_access.sql` after the HR catalog migration to let employee job titles grant platform access. Saving a **Project Manager** title grants Project Manager access; **Reviewer** and **Project Reviewer** grant Reviewer access. This migration protects role/access changes from self-escalation and updates project-management and submission-review database checks.

If saving an employee's job title fails while updating platform access, apply `supabase/migrations/202610220008_hr_employee_platform_access_rpc.sql` after the access migration. It routes HR access updates through a narrowly scoped function that verifies the caller is a Super Admin, and the HR dashboard displays database error messages directly.

Apply `supabase/migrations/202610230001_hr_admin_roles_from_hr.sql` after the HR platform-access RPC migration. It adds **Super Admin** to the configurable title list. HR job titles **Super Admin**, **Project Manager**, **Reviewer**, and **Project Reviewer** promote linked Tester/Client accounts into the matching admin workspace. Promotion is limited to a current Super Admin, and Super Admin assignment requires an explicit confirmation in the HR page. The employee record stores the original Tester/Client role so removing the privileged job title restores it. Existing Admin accounts continue to be managed through Admin Management. A promoted employee should reload the app or sign out and back in to load the new role and navigation. Reviewer and Project Manager employees keep an **Employee HR** link for their own records; only Super Admins see HR Management.

Apply `supabase/migrations/202610220009_hr_employee_welcome_email_tracking.sql` after the HR employee management migration to track employee email delivery.

Apply `supabase/migrations/202610220010_hr_employee_contract_email_tracking.sql` after the welcome-email tracking migration. New employees receive a welcome email with a draft employment-terms PDF attached. Existing employees receive an updated draft PDF when their job title, compensation type, rate, currency, or pay frequency changes. A saved terms snapshot prevents repeat messages for unchanged terms and allows a later HR save to retry after a failed delivery. Existing employees without a saved contract snapshot receive their first draft PDF the next time HR saves their profile. The PDF is generated from saved HR and profile data and is prominently marked **Draft - For Legal Review - Not a Signed Agreement**; it is a review copy, not a final or signed contract. Deploy/restart the email backend with the current `server.js`, configure at least one supported email provider, `SUPABASE_URL`, and `SUPABASE_ANON_KEY`, and set the frontend `VITE_EMAIL_BACKEND_URL` to that backend's `/api/project-email` endpoint. The HR screen displays email-backend errors and confirms when the backend accepted the message and PDF attachment; acceptance does not guarantee delivery to the recipient's mailbox.

The legacy project-email migration disabled automatic application and invitation emails. New QA application and applicant-review actions have since been retired; administrators can still invite existing participants directly to projects. Supabase Auth signup confirmations and password resets are separate and are not changed by this migration.

Google sign-in/sign-up is offered alongside email and password authentication through Supabase Auth. To enable it, configure the Google OAuth client in Supabase **Authentication → Providers → Google**, add Supabase's callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) to the Google OAuth client's authorized redirect URIs, and add the production app URL to Supabase's allowed redirect URLs. Email/password signup confirmation and password reset remain handled by Supabase Auth. Apply `supabase/migrations/202610220012_link_google_signup_referrals.sql` to retain referral attribution for first-time Google signups that arrive with a referral code.

Employee self-service includes onboarding task completion, server-timestamped clock-in/clock-out, leave requests, and read access to their own compensation, payroll history, and performance reviews. HR tables use row-level security to limit employees to their own records. Payroll is tracking-only: adding a record or marking it paid does not send money or invoke the M-Pesa/PayPal payout integrations. No external payment account details are stored by this HR feature.

Apply `supabase/migrations/202610220007_admin_tester_mode.sql` to let Admin accounts use the Tester workspace and request payouts for their own tester activity without changing their stored Admin role or access level. Admins can switch between workspaces from the top navigation.

After applying both project-operations migrations, open **PM Operations**, choose **Manage** on a project listing, then configure that project’s status sheet, optional eligibility sheet, fixed completion payment, and payment date under **Integrations**. Save the settings and sync from **Completion & issues**; rows marked **Claimed Complete** with an email are added to that project’s payroll schedule. Participant and status views display their saved database snapshots until the next sheet sync. Each project has separate settings and records.

Apply `supabase/migrations/202610150001_project_manager_workflows.sql` after the tiered-admin migration (`202610140001`) and the Applause consent-reminder migrations through `202610060018_queue_consent_reminders_to_sheet_emails.sql`. It supports Project Manager project operations and Applause status/consent-reminder work while limiting project views to completion/status data and withholding payroll schedules, payout settings, and integration controls. The **My Tasks** page shows each PM/reviewer their logged submission reviews, account requests, and Applause follow-ups; Super Admins see team-wide activity. Project Manager syncs update status snapshots only, while payroll scheduling and completion-approval emails remain Super Admin sync actions. The legacy QA application review and screener functions from this historical migration are retired by the cleanup migration in section 6.

Apply `supabase/migrations/202610060007_applause_wallet_credits.sql` after `202610060004_platform_member_payroll.sql`. It snapshots the configured project completion amount on the approval email, shows each tester their own approved project payroll in the wallet, and includes scheduled project credits in payout balance validation. A scheduled credit remains in the wallet until it is externally marked paid or cancelled.

Apply `supabase/migrations/202610060008_applause_consent_pending_reminders.sql` after `202610060007_applause_wallet_credits.sql`, then apply `supabase/migrations/202610060009_consent_reminder_email_audit.sql`, `supabase/migrations/202610060012_consent_reminders_for_external_testers.sql`, `supabase/migrations/202610060013_drop_legacy_consent_reminder_profile_unique.sql`, `supabase/migrations/202610060014_dedupe_consent_reminders_by_recipient.sql`, `supabase/migrations/202610060015_prefer_applause_recipient_email.sql`, `supabase/migrations/202610060016_external_reminder_contact_email.sql`, `supabase/migrations/202610060017_match_reminders_by_google_email.sql`, and `supabase/migrations/202610060018_queue_consent_reminders_to_sheet_emails.sql`. In **Completion & issues**, admins can select synced rows with `CONSENT NAME` set to `Pending` and click **Email selected testers**. Rows with an email are queued whether or not they match a registered tester profile. The sheet's Google Email is used when present, falling back to Tester Email. Selected rows sharing the same email produce one reminder per queue operation. Every reminder uses the same `Hello tester` salutation and includes the configured project payout amount, project deadline/lock date, and a Slack link to Kenyan support. The running email backend processes and retries queued reminders through Brevo; clicking again intentionally resends selected recipients that were already sent or failed. Manual sends and their current delivery status appear in that project’s **Emails** history.

## 2. Configure local environment

Copy `.env.example` to `.env.local` and set:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

These values are required. The login page uses Supabase password authentication and Google OAuth and will not open the application without a valid authenticated session.

For Google OAuth, enable Google under **Authentication > Providers** in Supabase and add Supabase's callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) to the Google OAuth client's authorized redirect URIs.

In Supabase **Authentication > URL Configuration**, keep **Site URL** set to the canonical production URL and add each local app origin to **Redirect URLs**. For this project's usual development ports, add:

```text
http://localhost:3000/**
http://localhost:3001/**
http://localhost:5173/**
http://127.0.0.1:3000/**
http://127.0.0.1:3001/**
http://127.0.0.1:5173/**
```

Add the deployed production URL to **Redirect URLs** as well. If a local callback URL is not allowlisted, Supabase can fall back to its production Site URL after authentication. Local development uses the current browser origin for OAuth, confirmation, and password-reset callbacks; production can optionally set `VITE_APP_URL` to its canonical app origin.

Accepting a project invitation enforces the same required tester details as applying to a project, including the uTest account screenshot and the ID/voice-recording confirmations. These values are saved to the tester's existing `profiles.profile_data` JSON and the invitation's existing `application_utest_details` row, so no additional migration is needed when the application-detail migrations are already applied.

## 3. Configure project email delivery

This app includes a live project application and invite email path using the Express backend in `server.js`. The frontend calls the backend with the project metadata and candidate email, and the backend sends the message using the Brevo API. Supabase remains responsible for authentication and database access.

When a Super Admin adds a new employee in HR Management, the email backend verifies the signed-in Super Admin and the employee's linked Trainluna profile before sending a welcome email. It explains that the employee's set pay rate is reviewed every two weeks and revisions are based on performance. The email is sent only after the employee profile and any applicable platform access update have succeeded; editing an existing employee does not send another welcome email. If delivery fails, the HR dashboard reports that the employee was created but the email was not sent.

In the submissions review queue, approving a bug report or task deliverable saves its approved status and payout amount to Supabase before notifying the tester. The tester's wallet balance and transaction history are calculated from approved submissions, so the approved project amount is credited once and remains available after signing in again. The same email backend sends the approval notice; it verifies the signed-in administrator or project owner against the saved submission and gets the tester's recipient address from their profile. If email delivery fails after approval, the dashboard reports the email error while leaving the saved approval and wallet credit intact.

New QA application and application-approval actions have been retired. Administrators can still invite existing participants directly to projects. The legacy `project_email_outbox` worker is disabled by default and only runs when `PROJECT_INVITATION_EMAIL_AUTOMATION_ENABLED=true`; automatic delivery should remain disabled for the current quota-saving configuration.

Marketplace notification events are stored in the existing in-app notification center. Apply `supabase/migrations/202612020002_marketplace_notifications.sql` after the marketplace migrations to add per-user notification preferences, event triggers, a protected email outbox, and retryable delivery. If the cancellation migration (`202611300006_marketplace_cancellations_disputes.sql`) is not yet applied, Phase 10 skips only its cancellation trigger and emits a notice; apply Phase 7 and rerun Phase 10 to enable cancellation alerts. The backend schedules marketplace deadline and one-hour unanswered-message reminders when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are configured. Marketplace notification email delivery remains disabled unless `MARKETPLACE_NOTIFICATION_EMAIL_AUTOMATION_ENABLED=true` is set in the backend environment and at least one supported provider is configured. This setting is separate from the legacy project-invitation email flag.

Apply `supabase/migrations/202612050005_transactional_marketplace_emails.sql` after the organization Jobs Board migration, the marketplace notification migration, and the marketplace service approval migration. It queues preference-aware, deduplicated application emails for candidates and hiring organizations, candidate emails for shortlisted/approved/rejected job decisions, freelancer emails for service approval/rejection with admin feedback, and a single reminder when the newest marketplace chat message has had no reply for one hour. These emails use the existing retryable marketplace notification outbox; delivery requires `MARKETPLACE_NOTIFICATION_EMAIL_AUTOMATION_ENABLED=true` and a configured email provider. The reminder is deduplicated per newest message and is not sent if a newer reply exists.

Apply `supabase/migrations/202612050006_public_job_discovery.sql` after `202612050002_organization_jobs_board.sql`. This grants anonymous users read access only to published, non-expired job listings. Applications and applicant records remain authenticated and protected by their existing policies. The public landing page's **Find jobs** link opens the jobs directory; applying still requires a Trainluna account.

The historical `supabase/migrations/202612050004_job_offer_payout_verification.sql` introduced offer acceptance and an optional payout-verification payment. Apply the newer `supabase/migrations/202612070008_job_offer_and_task_workflow.sql` after that migration and the organization Jobs Board migration to disable the payment requirement, add freelancer offer declines, and create the protected job task workflow. In **Organization jobs → View applicants**, select **Send offer**; the freelancer can accept or decline without paying. After acceptance, the organization can assign tasks and review submissions, while the freelancer can start work, submit it with a note, and respond to requested changes. Applying migration 008 is required before using the updated flow.

Apply `supabase/migrations/202612050007_private_job_application_resumes.sql` after the Jobs Board migration. It creates the private `job-application-resumes` storage bucket with a 10 MB limit and PDF/DOC/DOCX allowlist. Resume uploads are scoped to an applicant's own folder and open job; submitted resume files can be read only by that applicant and the hiring organization, through short-lived signed links.

Apply `supabase/migrations/202612070009_hourly_rates.sql` after `202612070008_job_offer_and_task_workflow.sql` and the marketplace seller-profile and Jobs Board migrations. Freelancers can set an optional public KES hourly rate in **Profile Settings → Work & Recommendations**, and organizations can set job compensation as hourly, monthly, yearly, or per-project. Existing job listings retain their unspecified pay period.

Phase 9 public discovery requires `202612020001_marketplace_search_discovery.sql` followed by `202612020002_marketplace_notifications.sql` and `202612020003_marketplace_discovery_analytics.sql` after the marketplace base migrations. Deploy the `/services/:id/:slug` and `/sitemap.xml` Vercel handlers with `SUPABASE_URL` and the public `SUPABASE_ANON_KEY` (or `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`); optionally set `APP_URL` to the canonical production origin. These handlers use only the public key and public marketplace RPCs. The analytics event table is not directly readable by browser roles.

Applause sheet syncs also queue a **project completion approved** email when a participant's status first changes to `Claimed Complete`. Only rows matched to a registered Trainluna tester profile are eligible; matching uses the tester's platform email or saved uTest ID, and unmatched sheet participants are never emailed. A persistent `project_applause_approval_email_outbox` row keyed by project and tester prevents duplicate messages across later syncs. The status sync now updates its saved snapshot in place so it can detect newly completed rows without treating every hourly refresh as a new approval. The same backend outbox worker sends these emails and retries delivery failures.

1. Create a Brevo account and generate an SMTP API key.
2. Add the following values to your server environment (not your browser Vite config):

```env
BREVO_API_KEY=your-brevo-api-key
BREVO_SENDER_EMAIL=admin@trainluna.com
APP_URL=https://trainluna.com
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-or-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key
SLACK_BOT_TOKEN=xoxb-your-slack-bot-token
```

To DM members their Applause project status after an administrator manually clicks **Sync now**, create and install a Slack app in the same workspace as the members. Grant its bot token the `users:read.email`, `im:write`, and `chat:write` scopes, reinstall the app after changing scopes, and set its `xoxb-...` token as `SLACK_BOT_TOKEN` in the backend environment. The project Google Email is used first, with Tester Email as fallback; emails are matched to Slack workspace members. Each matched member receives their project status, consent status, ID scan status, and issues. Duplicate sheet rows with the same email produce one DM per manual sync. Rows without email and emails not found in the workspace are not messaged. Automatic page-load/hourly sheet refreshes do not send Slack DMs. Keep the bot token server-only; never add it to a `VITE_` variable or commit it.

Tester signup and the first project-workspace checklist link users to the Trainluna Slack shared invitation. Users must accept that invitation themselves, preferably with the same email address as their Trainluna account, then open the support channel to introduce themselves. Existing testers can use the same workspace checklist link. This shared-invite flow does not automatically add members to Slack; programmatic invitations require Slack Enterprise admin API access.

Apply `supabase/migrations/202610050002_project_approval_email_outbox.sql` after the earlier migrations. The worker requires `SUPABASE_SERVICE_ROLE_KEY` so it can atomically claim queued jobs and update delivery status; keep this key only in the email backend environment. Never add it to browser variables or expose it through a `VITE_` setting. The migration prevents non-admins and non-owners from approving applications and denies browser roles access to the outbox.

Apply `supabase/migrations/202610060002_applause_approval_email_outbox.sql` to enable uTest/Applause completion approval emails. It adds the project-scoped deduplication/outbox table, updates the Applause sync RPC to preserve status transitions, and adds worker-only claim/complete RPCs. Restart the email backend after applying the migration so its worker begins processing these jobs.

Admins can review queued, sent, and failed completion approval emails in **Approval Email Log**. The log is read from the protected outbox through an admin-authenticated backend endpoint; the browser does not receive direct access to the service-role-only email table.

Apply `supabase/migrations/202610060005_qualify_project_email_outbox_claim.sql` after the legacy approval outbox migration if the backend logs an ambiguous `attempt_count` error while claiming project emails. It qualifies the outbox columns in the claim function; the backend isolates worker queues so an error in one queue does not stop the Applause completion approval email queue.

Apply `supabase/migrations/202610060004_platform_member_payroll.sql` after the Applause outbox migration. It links scheduled project payroll entries to a registered tester profile, cancels any pending legacy schedule that cannot be matched to a Trainluna tester by account email or saved uTest ID, and updates the sync RPC so future schedules are created only for matched platform members. Approval emails and scheduled payments both exclude external sheet-only accounts. Admins can review the approval-backed project schedules under **Payments & Schedules**; that page is a report/export view and does not execute those scheduled payments.

`SUPABASE_URL` and `SUPABASE_ANON_KEY` are also required for the backend to verify the signed-in administrator before sending manually requested eligibility, invite, rejection, or uTest-account-update emails. Use the public anon/publishable key for `SUPABASE_ANON_KEY`; these values belong in the email backend environment and are separate from the frontend's `VITE_` build variables.

Email delivery supports Brevo, Mailjet, and Sender. Configure at least one provider. By default, the backend tries Brevo, then Mailjet, then Sender; set `EMAIL_PRIMARY_PROVIDER` to `mailjet` or `sender` to choose a different first provider. It proceeds to the next configured provider only after an explicit quota/rate-limit rejection (including Sender's temporary SMTP rate-limit responses). It does not retry through another provider after network errors or ambiguous server failures, to reduce the risk of duplicate messages. When a provider's limit resets, it is tried first again according to the configured order.

To configure Sender, open **Transactional emails → Setup instructions → SMTP** in the Sender dashboard and create an SMTP user. Set `SENDER_SMTP_USER` and `SENDER_SMTP_PASSWORD` to those generated credentials. Verify the sending domain/address in Sender and set `SENDER_SENDER_EMAIL` to that verified address. The integration uses Sender's TLS SMTP relay and supports the generated PDF attachment used by HR emails.

```env
BREVO_API_KEY=...
BREVO_SENDER_EMAIL=admin@trainluna.com
MAILJET_API_KEY=...
MAILJET_API_SECRET=...
MAILJET_SENDER_EMAIL=admin@trainluna.com
MAILJET_SENDER_NAME=Trainluna
SENDER_SMTP_USER=your-sender-smtp-username
SENDER_SMTP_PASSWORD=your-sender-smtp-password
SENDER_SENDER_EMAIL=admin@trainluna.com
SENDER_SENDER_NAME=Trainluna
EMAIL_PRIMARY_PROVIDER=brevo
```

Create and verify the sender identity/domain with each provider and publish the DNS records that provider requires (SPF/DKIM, plus DMARC). Keep all provider credentials server-side; never use `VITE_` prefixes for them.

3. On the VPS, keep these values server-only in the backend environment:

```env
PORT=3002
CORS_ORIGINS=https://trainluna.com,https://www.trainluna.com
```

Set `VITE_EMAIL_BACKEND_URL` in the frontend hosting provider's build environment to the public HTTPS URL of the deployed Express backend. Do not set it to `localhost`; localhost is only used as the development fallback. This value is bundled into the frontend, so redeploy after adding or changing it.

```env
VITE_EMAIL_BACKEND_URL=https://<your-public-backend-host>/api/project-email
```

The VPS should expose the backend through Nginx or another HTTPS reverse proxy. If the backend shares the Trainluna domain, configure that proxy to route `/api/*` to `server.js`; otherwise, use the backend host's public URL. Do not expose Brevo or Mailjet credentials through a `VITE_` variable.

Keep this backend process supervised and running continuously. Project invitation outbox delivery is disabled by default. Do not set `PROJECT_INVITATION_EMAIL_AUTOMATION_ENABLED=true` unless you intentionally want automatic invitation emails enabled again and have restored the database queue trigger. The legacy application screener worker has been removed.

To inspect queued or failed approval messages in the Supabase SQL editor:

```sql
select id, application_id, project_id, status, attempt_count, next_attempt_at, last_error, created_at
from public.project_email_outbox
where status in ('pending', 'failed')
order by created_at desc;
```

4. The function payload is:

```json
{
  "type": "application",
  "toEmail": "applicant@example.com",
  "toName": "Jane Doe",
  "projectTitle": "Checkout Flow QA",
  "projectCompany": "Northstar Commerce",
  "projectDescription": "Review the checkout flow across mobile and desktop and document defects.",
  "projectDeadline": "2026-10-15",
  "projectCategory": "Payment & Checkout",
  "actionUrl": "https://trainluna.com/?project=proj_123"
}
```

The subject changes automatically for application vs. invite emails, and the action URL is included in both messages so the tester can open the project and act immediately.

## 4. Configure Cloudinary

1. Create a Cloudinary account.
2. Create an unsigned upload preset under **Settings > Upload > Upload presets**.
3. Restrict the preset to the file types and maximum sizes your upload workflows allow. Marketplace listings accept up to three JPG, PNG, GIF, or WEBP images (10 MB each) and one MP4 or WEBM video (50 MB).
4. Add these values to `.env` or `.env.local`, then restart the dev server:

```env
VITE_CLOUDINARY_CLOUD_NAME=your-cloud-name
VITE_CLOUDINARY_UPLOAD_PRESET=your-unsigned-upload-preset
```

Bug evidence and task deliverables upload through `src/lib/cloudinary.ts`. The attachment records retain the secure URL, public ID, resource type, MIME type, and size.

For private evidence in production, replace unsigned browser uploads with a signed upload endpoint or Supabase Edge Function. Never expose a Cloudinary API secret in Vite client variables.

## 4. Seed projects into Supabase

Create and confirm the demo owner user through Supabase Auth. Run the owner migration, then seed projects. The seed command uses the admin owner profile. You can optionally provide a specific profile UUID with `SUPABASE_SEED_CLIENT_ID`. Run it from a server terminal with the secret key kept out of the browser and out of Git:

PowerShell:

```powershell
$env:SUPABASE_URL = 'https://your-project.supabase.co'
$env:SUPABASE_SERVICE_ROLE_KEY = 'your-server-only-secret-key'
npm run seed:projects
```

The seed script reads `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and optional `SUPABASE_SEED_CLIENT_ID` from `.env.local` or `local.env`. It also accepts the older `SUPABASE_SECRET_KEY` name. Keep those files local; both filenames are ignored by Git.

The command imports the current project catalog, stores the complete project object in `project_data`, and upserts the projects safely. Once seeded, the app loads active projects from Supabase instead of using the browser's hardcoded project catalog.

## TinyPesa marketplace payments and Safaricom tester payouts

Project applications are free; the application-fee collection pipeline was retired by `supabase/migrations/20261213115155_retire_project_application_fee_collection.sql`. The migration sets all project fees to zero and prevents new nonzero fees. Historical payment records are retained for audit, reconciliation, and refunds.

Trainluna also uses B2C to send approved tester payouts to Kenyan Safaricom numbers. Payout requests remain pending until an administrator reviews the recipient and converted KES amount and confirms the transfer.

Create and verify a TinyPesa account, create a short link, and obtain its link username and API key. After applying `202612050008_marketplace_tinypesa_vault.sql`, a Super Admin can enter the username, API URL, link API key, and callback token in **Marketplace Settings → TinyPesa payment credentials**. Secrets are stored encrypted with Supabase Vault and are never returned to the browser. The backend uses these credentials for marketplace checkouts. Existing `TINYPESA_*` backend variables remain as a temporary fallback until credentials are saved in Marketplace Settings.

Configure the relevant webhook URLs in TinyPesa using the same callback token saved in Marketplace Settings:

```text
https://trainluna.com/api/tinypesa/stk/marketplace?token=<TINYPESA_CALLBACK_TOKEN>
https://trainluna.com/api/tinypesa/stk/job-payout-verification?token=<TINYPESA_CALLBACK_TOKEN>
```

The legacy application-fee callback is only needed temporarily to reconcile checkouts created before fee collection was retired. Do not start new application-fee checkouts.

### Test TinyPesa callbacks against a local checkout

TinyPesa sends server-to-server webhooks; the browser stays on the local Trainluna page and polls the payment backend. Keep the frontend on port `3000` and expose the payment backend on port `3002`:

1. Install the ngrok agent and authenticate it once with the authtoken from your ngrok dashboard (`ngrok config add-authtoken <YOUR_NGROK_AUTHTOKEN>`).
2. Start Trainluna locally with `npm run dev`.
3. In another terminal, run `npm run tunnel:payments`. Copy the HTTPS forwarding address ngrok prints.
4. In the TinyPesa short-link dashboard, set the link's `call_back_url` (or add a webhook/IPN) to `https://<NGROK_HOST>/api/tinypesa/webhook?token=<URL_ENCODED_TINYPESA_CALLBACK_TOKEN>`.

The unified local webhook routes marketplace (`MKT-`), job verification (`JPV`), and legacy application-fee (`CF`) references to their payment handlers. Keep ngrok running during the payment. Update the TinyPesa callback URL whenever the ngrok host changes. Do not tunnel the Vite frontend for provider callbacks. If external people also need to open the local website, expose port `3000` separately and keep the callback pointed at port `3002`.

The checkout page verifies the payment with TinyPesa status lookup while polling the backend, so it can reconcile a confirmed payment if webhook delivery is delayed. After the backend confirms payment, the marketplace opens the Orders view with a verified success message. TinyPesa's STK flow does not redirect the M-Pesa user back into the browser; completion is reported by the webhook and Trainluna status check.

TinyPesa's webhook has no signature header, so Trainluna requires this high-entropy callback token and independently checks each reported payment using TinyPesa's transaction-status API before marking it paid. Do not send the callback token or API key to the browser. TinyPesa's pre-KYC transaction limits apply; complete KYC before accepting production payments. Test with a small payment to a phone you control.

Only if using the legacy TinyPesa environment fallback, set these values in the email/payment backend environment. Safaricom B2C values are still required there for manual refunds and payouts:

```env
TINYPESA_API_URL=https://api.tinypesa.com/api/v1
TINYPESA_USERNAME=your-tinypesa-link-username
TINYPESA_LINK_API_KEY=your-tinypesa-link-api-key
TINYPESA_CALLBACK_TOKEN=long-random-secret-value
MPESA_ENV=sandbox
MPESA_CONSUMER_KEY=your-daraja-consumer-key
MPESA_CONSUMER_SECRET=your-daraja-consumer-secret
MPESA_INITIATOR_NAME=your-b2c-initiator-name
MPESA_SECURITY_CREDENTIAL=your-encrypted-initiator-credential
MPESA_SHORTCODE=your-organization-shortcode
MPESA_B2C_COMMAND_ID=BusinessPayment
MPESA_CALLBACK_BASE_URL=https://trainluna.com
MPESA_CALLBACK_TOKEN=long-random-secret-value
```

`MPESA_SECURITY_CREDENTIAL` is the Safaricom-certificate-encrypted initiator password for B2C; it is not the plain-text initiator password. Configure Daraja B2C credentials and callbacks only if manual fee refunds or tester payouts are enabled. Keep all provider keys, `SUPABASE_SERVICE_ROLE_KEY`, and callback tokens out of browser/Vite variables and Git. Generate separate high-entropy callback tokens for TinyPesa and Safaricom; rotate them if exposed.

Apply `supabase/migrations/202610050003_safaricom_b2c_payouts.sql` and then `supabase/migrations/202610060003_paypal_payouts.sql` after the prior project migrations. They add the USD-to-KES quote snapshot, Safaricom reconciliation fields, and PayPal payout tracking fields; move payout creation behind a server-only database function; and restrict new withdrawals to PayPal or Safaricom M-Pesa. Configure `SUPABASE_SERVICE_ROLE_KEY` in the backend too. Obtain the FX rate from ExchangeRate-API's public USD feed; the quote rate timestamp/source are stored with the payout request, displayed to the reviewer, and the administrator confirms the whole KES amount before dispatch.

`supabase/migrations/202611190001_application_fees_tinypesa.sql` is historical and was used to collect optional project application fees. New installations should still apply it before the generic-application migrations, which depend on its columns. Do not configure a new application fee. The application-fee refund operation remains available for legacy payments and submits a Daraja B2C transfer, keeping the refund in processing until Safaricom confirms it.

Configure PayPal Payouts in the PayPal Developer Dashboard and enable the Payouts permission for the REST app. Use sandbox credentials and PayPal sandbox accounts for testing before switching to a live app and live credentials. Add these server-only values to the backend environment:

```env
PAYPAL_ENV=sandbox
PAYPAL_CLIENT_ID=your-paypal-rest-app-client-id
PAYPAL_CLIENT_SECRET=your-paypal-rest-app-secret
```

Set `PAYPAL_ENV=live` only after the live PayPal app has Payouts access and has been tested. Never expose PayPal secrets through browser/Vite variables or commit them to Git.

The backend endpoints quote USD/KES and create authenticated payout requests; the admin-only payout-review screen dispatches M-Pesa and PayPal requests. Safaricom result/timeout callbacks update M-Pesa payout status. PayPal batch status is reconciled by the backend worker and payout requests remain processing until PayPal confirms an item result. Failed provider transfers release the reserved balance on the tester's next data refresh. Network timeouts and other ambiguous responses remain in `processing`; reconcile them with the provider before taking any retry action to avoid duplicate transfers. The backend's health endpoint reports whether PayPal payouts are configured and the selected environment, but does not disclose credentials.

Before launch, apply `supabase/migrations/202610060006_restrict_profile_role_updates.sql`. It grants authenticated users updates only to profile detail columns, preventing users from promoting themselves by editing `profiles.role`. Admin role changes continue through the admin-only database functions.

## 5. Run

```powershell
npm install
npm run dev
```

The current domain workflow context still contains sample data while the remaining mutations are being moved server-side, but authentication is always enforced through Supabase.

## 6. Retire legacy QA application workflows

Apply `supabase/migrations/202611290004_remove_legacy_qa_application_and_step_workflows.sql` after the historical application, screener, and project-step migrations. It removes new QA application/screener submission and guided-step review functionality while preserving existing application records, participant details, invitations, submissions, and payout history. The backend no longer runs a screener worker or exposes screener submission/reconciliation endpoints.

## 7. Freelancer service marketplace MVP

Apply `supabase/migrations/202611260001_freelancer_marketplace_mvp.sql` after the base Trainluna schema and the tiered admin access migration. It creates separate freelancer-service listings, favorites, unpaid service-order requests, and a centrally managed platform-fee setting. Testers can publish service offers; authenticated users can browse and save services and request another user's published service. Super Admins can set the platform fee from **Marketplace Settings**.

Apply `supabase/migrations/202611270001_public_marketplace_browse.sql` after the freelancer marketplace migration to show the newest 60 published service listings to signed-out visitors on the public landing page. The narrowly scoped RPC exposes only listing details and the seller's display name/avatar; it does not expose seller email, role, or other profile fields. Visitors must sign in to request a service. Any authenticated account can submit an unpaid request for another user's published service. Reload the PostgREST schema cache after applying the migration.

Apply `supabase/migrations/202611280002_freelancer_service_media.sql` after the public browse migration to persist listing image galleries and video URLs and expose them through the public browse RPC. Existing cover images are copied into the new media array. Configure the Cloudinary unsigned upload preset to allow the marketplace image and video formats and size limits above.

Apply `supabase/migrations/202611280003_any_authenticated_user_marketplace_orders.sql` after the freelancer marketplace migration to replace the client-only order-request policy. It allows any authenticated account to request another user's published service and prevents self-orders. Apply this migration before releasing the updated order-request UI.

Apply `supabase/migrations/202611280004_marketplace_order_quantity.sql` after the freelancer marketplace migration to persist the selected package quantity on each unpaid request. Existing requests are assigned a quantity of one.

Apply `supabase/migrations/202611280005_global_marketplace_currency.sql` after the marketplace order migrations. It preserves existing prices as KES, adds a seller-selected currency to service listings and unpaid order snapshots, and updates the public browse RPC. The supported currencies are listed in `src/lib/marketplaceCurrency.ts`. A seller's profile country only supplies the initial currency suggestion; sellers can choose another currency and set their own amount. Unknown or blank countries default to USD. No currency conversion or exchange-rate lookup is performed. The script can be rerun safely if an earlier manual attempt stopped partway through. Reload the PostgREST schema cache after applying the migration.

Apply `supabase/migrations/202611280006_marketplace_seller_profile_details.sql` after the currency migration. It backfills the public profile name and avatar from existing tester profile data when needed, and updates the public browse RPC to return those values. The script can be rerun safely if an earlier manual attempt stopped partway through. Reload the PostgREST schema cache after applying it.

Apply `supabase/migrations/202611280007_freelancer_service_package_tiers.sql` after the seller profile migration. It adds optional Standard and Premium package details to listings, snapshots the selected tier, price, description, and delivery time onto unpaid requests, validates requested package values through the order policy, and updates the public browse RPC. Reload the PostgREST schema cache after applying it.

Apply `supabase/migrations/202611290001_freelancer_messaging.sql` after the package-tier migration. It adds private buyer-freelancer conversations, text messages, unread counts, and read markers. Row-level security limits conversation and message access to the two participants; the conversation-start RPC lets buyers message a published service seller and lets sellers reply to buyers who already requested that service. Add the migration's messages table to the `supabase_realtime` publication when available; the migration does this automatically when the publication exists.

Apply `supabase/migrations/202611290002_freelancer_message_media.sql` after the messaging migration. It creates a private Supabase Storage bucket and participant-only storage policies for message attachments. The chat accepts JPG, PNG, WEBP, and GIF images up to 10 MB, and MP4 or WEBM videos up to 50 MB. Attachment URLs are short-lived signed URLs; do not make the message-media bucket public. Reload the PostgREST schema cache if the new message columns are not immediately available.

The Messages inbox supports live updates while a conversation is open. Text messages are limited to 5,000 characters; a message may include an image or video, with an optional text caption. Push/email notifications are not included. Service requests remain unpaid and messaging does not book work or collect payment. Sellers can configure Basic, Standard, and Premium prices and delivery times in the same currency. Standard and Premium are optional; their prices must not be lower than the preceding tier. Requests support a quantity of up to 10 (subject to the selected currency's 1,000,000-unit request limit) and collect requirements before submission. Price filters and sorting are only applied within the currency selected by the visitor; amounts in different currencies are never compared.

Apply `supabase/migrations/202611290003_freelancer_experience_ratings.sql` after the message-media migration. It exposes only aggregated freelancer experience ratings, rating counts, and the existing Top Rated tier for published service listings. The displayed rating is based on approved project work, not marketplace service reviews. Do not label freelancers as “Vetted Pro” unless a separate vetting process and verified status are implemented.

Apply `supabase/migrations/202611300001_marketplace_orders.sql` after the marketplace package, messaging, and ratings migrations. It creates real marketplace orders, order status history, KES TinyPesa payment records, and an append-only marketplace ledger. The order creation function snapshots the service terms, fee percentage, seller net amount, and delivery deadline. The payment functions are service-role-only; browser clients cannot mark orders as paid.

Marketplace checkout collects KES through M-Pesa. Orders priced in other currencies are converted to KES at checkout using the same exchange-rate source as M-Pesa payouts (rounded up to a whole shilling), and the rate used is stored on the payment. The backend uses the existing TinyPesa configuration and callback token, but uses a separate callback endpoint:

```text
https://trainluna.com/api/tinypesa/stk/marketplace?token=<TINYPESA_CALLBACK_TOKEN>
```

The payment backend verifies the TinyPesa transaction status, external reference, amount, phone number, and provider transaction ID before marking an order `paid`. Repeated callbacks are safe and do not duplicate ledger entries. The existing USD tester wallet is not used for marketplace orders.

Apply `supabase/migrations/202611300002_marketplace_order_workspace.sql` after the orders and payments migration to add the participant-only order workspace. It stores seller delivery notes, buyer revision requests, revision limits, and metadata for private delivery files. It also creates the `marketplace-order-files` private storage bucket with participant-scoped paths. The Orders workspace supports delivery notes, validated file uploads, signed file downloads, delivery acceptance, and revision requests.

Apply `supabase/migrations/202611300003_marketplace_reviews.sql` after the order workspace migration to enable verified marketplace reviews. Only the buyer of a completed order can submit one review, and the unique order constraint prevents duplicates. Public service review ratings are calculated only from published reviews. Sellers can submit one editable reply per review through the provided RPC.

Apply `supabase/migrations/202611300004_marketplace_review_moderation.sql` after the reviews migration to enable buyer review edits for seven days, review reports, and authenticated marketplace-admin hide/restore controls. Hidden reviews are excluded from public rating calculations.

Apply `supabase/migrations/202611300005_marketplace_custom_offers.sql` after the marketplace review migrations to enable custom offers in freelancer conversations. Sellers can send KES offers with scope, delivery days, and revisions; buyers can accept, request changes, or reject. Accepting an offer creates an immutable `awaiting_payment` marketplace order linked to the offer, so the existing TinyPesa checkout remains the payment path.

Apply `supabase/migrations/202612030003_marketplace_review_moderation_audit.sql` after the review moderation migration, then apply `supabase/migrations/202612030004_marketplace_service_approval.sql`. The first migration adds the marketplace audit log and audited review decisions. The second keeps new listings and edits to approved services hidden until a Super Admin approves them; existing published services remain live until edited. Rejections return the listing to the seller with administrator feedback.

Apply `supabase/migrations/202612030005_marketplace_admin_operations.sql` after the marketplace orders, order-workspace, cancellation/dispute, seller-profile, discovery-analytics, and `202612030003`/`202612030004` migrations. It adds audited service reports, category management, seller verification/suspension/level controls, order and payment search, dispute/refund administration, private delivery-file moderation, marketplace analytics, and audited fee updates. It also backfills marketplace seller profiles for existing tester accounts, hides suspended sellers' listings from public browsing, and blocks new orders for suspended sellers. Fee changes must use the audited RPC; direct authenticated table updates are revoked. Dispute resolutions record refund events and update marketplace accounting, but do not themselves issue a refund through TinyPesa or another external payment provider. The project owner confirmed this migration was applied successfully. If not already done, reload the PostgREST schema cache and smoke-test the Super Admin flows and role/RLS behavior.

Apply `supabase/migrations/202612030006_marketplace_seller_availability_calendar.sql` after the Phase 12 marketplace operations migration. It adds a protected seller-owned weekly schedule (one window per weekday) and full-day time-off dates, with public read access limited to non-suspended seller calendars. Sellers manage their calendar through the profile settings page; buyers see the hours in the seller's saved profile time-zone label on service details. This is informational only: it does not reserve appointments or change the existing order flow. Reload the PostgREST schema cache after applying it.

Apply `supabase/migrations/202612030007_marketplace_personal_analytics.sql` after the discovery analytics and marketplace order migrations. It adds a private, authenticated RPC for seller and buyer analytics over 7, 30, or 90 days. Sellers see metrics only for their own services; buyers see only their own discovery activity and orders. Raw event rows remain inaccessible to browser roles. Reload the PostgREST schema cache after applying it.

Apply `supabase/migrations/202612030008_marketplace_manual_subscriptions.sql` after the marketplace order, discovery analytics, and service approval migrations. Sellers can enable weekly and/or monthly plans on KES listings; subscribers keep the package price they chose and manually pay each renewal through the existing order checkout. Cancellation takes effect at the end of the paid period. A renewal must be created within the 7-day grace period; an order created in time remains payable through the existing Orders flow. Subscription cycles create ordinary marketplace orders, so each cycle uses the existing payment, delivery, review, and earnings flow. No payment method is stored and no automatic charges are made. Reload the PostgREST schema cache after applying it.

Apply `supabase/migrations/202612030009_marketplace_milestone_hourly_contracts.sql` after the custom-offer, marketplace-order, seller-operations, and marketplace-notifications migrations. Sellers can send milestone or hourly proposals in a service conversation; buyers accept or decline. Each milestone is funded as a separate KES marketplace order, and the next milestone is unavailable until the previous order is completed. For hourly contracts, sellers submit time in 15-minute increments (up to 24 hours per entry); buyers approve or reject each entry, and approval creates a one-time order. The existing Orders checkout, delivery, dispute, and earnings flows apply; hourly invoices round the computed amount to the nearest whole shilling. Contract and time-entry actions create in-app notifications with a link back to the conversation. Contract, milestone, and time-entry rows are participant-readable, with writes restricted to authenticated RPCs. Reload the PostgREST schema cache after applying it.

Apply `supabase/migrations/202612030010_marketplace_buyer_briefs.sql` after the marketplace notifications (`202612020002`), category/operations (`202612030005`), and contracts (`202612030009`) migrations. Clients and marketplace admins can publish project briefs with an active category and whole-KES budget range; briefs accept proposals for 30 days. Testers can submit one fixed-price proposal per brief within the posted budget and message the buyer in the brief-linked conversation. The buyer can decline proposals, close the brief, or accept one proposal; accepting atomically creates a normal awaiting-payment KES marketplace order and rejects the remaining proposals. Proposal and brief writes are restricted to database RPCs, and participant reads are protected by RLS. Reload the PostgREST schema cache after applying it. The owner should smoke-test publication, seller visibility, proposals, notifications, one-time acceptance, order payment, and role separation before production use.

Apply `supabase/migrations/202612040001_marketplace_briefs_admin_tester_mode.sql` after `202612030010_marketplace_buyer_briefs.sql` if admin accounts will use the Tester workspace. Admin accounts retain the database role `admin` when switching workspaces, so this migration updates the brief browsing and proposal RPCs to permit their seller-side workflow. Because the database cannot see the local workspace toggle, the role allowance applies to admin accounts calling these RPCs in any workspace. It does not change buyer permissions or proposal/order validation.

The project owner confirmed migrations `202612030006` through `202612030010` have been applied to the current Supabase project. Do not rerun these migrations there; use the instructions above when setting up a new environment.

The marketplace Dashboard tab is now available for authenticated users. It summarizes active orders, awaiting-payment orders, completed orders, buyer spend, or seller net order value using the existing marketplace order records. No additional migration is required for the dashboard view.

Apply `supabase/migrations/202612070006_customer_support_chat.sql` after the base schema and tiered admin access migrations. It creates authenticated client/freelancer support conversations, customer/admin messages, assignment and status RPCs, and participant/admin row-level security. All administrator tiers can use the Support Inbox; customers must sign in before starting an in-app chat. After applying it, reload the PostgREST schema cache and verify client/freelancer access, admin assignment, realtime replies, and customer isolation.

Apply `supabase/migrations/202612070007_customer_support_chat_attachments.sql` after the support chat migration to enable private image, video, and document attachments in customer/admin chats. Attachments are limited to five files and 50 MB total per message; images and documents are limited to 10 MB each, videos to 50 MB each. The migration creates private storage policies and a guarded message RPC. Reload the PostgREST schema cache after applying it, then verify both customer uploads and assigned-admin replies.

Apply `supabase/migrations/202612130001_generic_project_applications.sql` after the existing project and application-fee migrations. It enables authenticated freelancers to submit a project application with a short experience statement and optional portfolio link. Application decisions remain owner/admin-controlled; freelancers can only accept or decline invitations.

Then apply `supabase/migrations/20261213115155_retire_project_application_fee_collection.sql`. It makes all project applications free, removes payment holds from slot capacity, and disables creation of new fee checkouts while retaining historical payment and refund records. Reload the PostgREST schema cache and deploy the updated frontend and backend; verify a new application submits without an M-Pesa prompt, and confirm administrators can still review/refund any legacy payments.

Apply `supabase/migrations/20261213123100_project_application_form_opens.sql` to record the first Google Form open by each signed-in freelancer for a project. This records link opens only; Google Form submissions must still be checked in Google Forms or its response sheet. Admins can add the optional Google Form URL when creating or editing a project; projects without a URL continue using Trainluna's application form. After matching applicants against the response sheet, admins can send individual or batch project invitation emails from the Google Form activity list. The migration enables row-level security so freelancers see only their own opens while project owners and project staff can review the project's open history.

Non-KES services remain request-only until a payment provider and settlement model for those currencies are implemented. Do not expose TinyPesa credentials, callback tokens, or `SUPABASE_SERVICE_ROLE_KEY` through browser variables.

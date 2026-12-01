drop trigger if exists queue_consented_application_screener_before_write
  on public.application_utest_details;
drop trigger if exists enqueue_consented_application_screener_after_write
  on public.application_utest_details;
drop trigger if exists apply_organization_hiring_screener_consent_before_write
  on public.application_utest_details;
drop trigger if exists applications_log_manager_activity
  on public.applications;
drop trigger if exists enforce_tester_project_completion_before_application_insert
  on public.applications;
drop trigger if exists enforce_tester_project_completion_before_application_update
  on public.applications;
drop trigger if exists prevent_tester_application_lock_bypass_before_update
  on public.applications;
drop trigger if exists enforce_required_project_steps_before_completion
  on public.submissions;

drop policy if exists "testers apply" on public.applications;

drop function if exists public.queue_consented_application_screener();
drop function if exists public.enqueue_consented_application_screener();
drop function if exists public.apply_organization_hiring_screener_consent();
drop function if exists public.claim_application_screener_submission();
drop function if exists public.complete_application_screener_submission(uuid, text, text);
drop function if exists public.reconcile_confirmed_application_screener(uuid, text);
drop function if exists public.admin_reconcile_application_screener(uuid, uuid, jsonb, boolean);
drop function if exists public.approve_application_after_screener(uuid);
drop function if exists public.approve_project_application(uuid, boolean, text, jsonb);
drop function if exists public.fetch_project_manager_applications();
drop function if exists public.match_project_applause_application(uuid, text[]);
drop function if exists public.log_project_application_activity();
drop function if exists public.request_application_utest_details(uuid);
drop function if exists public.complete_application_utest_details_request(uuid, text, text);
drop function if exists public.admin_save_application_utest_details(uuid, text, text);
drop function if exists public.get_project_application_restriction();
drop function if exists public.set_project_application_restriction(boolean);
drop function if exists public.enforce_tester_project_application_completion();
drop function if exists public.prevent_tester_application_lock_bypass();
drop function if exists public.get_project_step_requirements(uuid);
drop function if exists public.set_project_step_requirements(uuid, jsonb);
drop function if exists public.submit_project_step_progress(uuid, jsonb, jsonb);
drop function if exists public.fetch_pending_project_step_reviews();
drop function if exists public.review_project_step(uuid, uuid, text, boolean, text);
drop function if exists public.enforce_required_project_steps_before_completion();

drop table if exists public.application_screener_outbox;
drop table if exists public.application_screener_submissions;
drop table if exists public.application_utest_update_requests;
drop table if exists public.application_drafts;
drop table if exists public.project_application_restriction_settings;
drop table if exists public.project_step_progress;
drop table if exists public.project_step_review_history;
drop table if exists public.project_step_requirements;

alter table public.application_utest_details
  drop constraint if exists application_utest_details_screener_status_check,
  drop column if exists gmail_email,
  drop column if exists gender,
  drop column if exists gender_other,
  drop column if exists fluent_languages,
  drop column if exists language_other,
  drop column if exists recording_space_available,
  drop column if exists screener_device_type,
  drop column if exists screener_device_other,
  drop column if exists screener_os_version,
  drop column if exists screener_consent,
  drop column if exists screener_consent_at,
  drop column if exists screener_consent_source,
  drop column if exists screener_submission_status,
  drop column if exists screener_submission_error,
  drop column if exists screener_submitted_at,
  drop column if exists admin_reconciled_by,
  drop column if exists admin_reconciled_at;

notify pgrst, 'reload schema';

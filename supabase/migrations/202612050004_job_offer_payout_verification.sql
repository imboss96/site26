alter table public.marketplace_settings
  add column if not exists payout_verification_deposit_kes integer not null default 0
    check (payout_verification_deposit_kes between 0 and 10000);

alter table public.job_applications
  drop constraint if exists job_applications_status_check;
alter table public.job_applications
  add constraint job_applications_status_check
    check (status in ('submitted', 'reviewing', 'shortlisted', 'approved', 'accepted', 'rejected'));

alter table public.job_applications
  add column if not exists payout_verification_status text not null default 'not_started'
    check (payout_verification_status in ('not_started', 'pending', 'verified', 'failed')),
  add column if not exists payout_verification_required_kes integer not null default 0
    check (payout_verification_required_kes between 0 and 10000),
  add column if not exists payout_verified_phone text,
  add column if not exists payout_verified_at timestamptz,
  add column if not exists payout_verification_credit_kes integer not null default 0
    check (payout_verification_credit_kes >= 0);

create table if not exists public.job_payout_verification_payments (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  amount_kes integer not null check (amount_kes between 1 and 10000),
  phone_number text not null,
  terms_accepted_at timestamptz not null default clock_timestamp(),
  status text not null default 'pending'
    check (status in ('pending', 'initiating', 'paid', 'failed', 'expired')),
  hold_expires_at timestamptz,
  stk_claim_token uuid,
  tinypesa_request_id text unique,
  provider_external_reference text unique,
  mpesa_receipt text,
  failure_reason text,
  callback_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists job_payout_verification_payment_applicant_idx
  on public.job_payout_verification_payments (applicant_id, application_id, created_at desc);

alter table public.job_payout_verification_payments enable row level security;
revoke all on public.job_payout_verification_payments from anon, authenticated;
grant all on public.job_payout_verification_payments to service_role;

create or replace function public.admin_set_payout_verification_deposit_kes(p_amount_kes integer, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_amount integer;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if p_amount_kes is null or p_amount_kes < 0 or p_amount_kes > 10000 then
    raise exception using errcode = '22023', message = 'Verification deposit must be between KES 0 and KES 10,000.';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'Provide an administrator reason between 10 and 2,000 characters.';
  end if;

  select payout_verification_deposit_kes into v_previous_amount
  from public.marketplace_settings
  where singleton = true
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Marketplace settings were not found.';
  end if;

  update public.marketplace_settings
  set payout_verification_deposit_kes = p_amount_kes,
      updated_by = auth.uid(),
      updated_at = clock_timestamp()
  where singleton = true;

  perform public.record_marketplace_admin_audit(
    'payout_verification_deposit_updated',
    'marketplace_settings',
    '00000000-0000-0000-0000-000000000001'::uuid,
    jsonb_build_object('payout_verification_deposit_kes', v_previous_amount),
    jsonb_build_object('payout_verification_deposit_kes', p_amount_kes),
    p_reason
  );
  return p_amount_kes;
end;
$$;

revoke update on public.marketplace_settings from authenticated;
revoke all on function public.admin_set_payout_verification_deposit_kes(integer, text) from public, anon, authenticated;
grant execute on function public.admin_set_payout_verification_deposit_kes(integer, text) to authenticated;

create or replace function public.update_job_application_status(p_application_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_current_status text;
  v_deposit integer;
begin
  if p_status not in ('reviewing', 'shortlisted', 'approved', 'rejected') then
    raise exception using errcode = '22023', message = 'Choose a valid application status.';
  end if;

  select job.organization_id, application.status into v_organization_id, v_current_status
  from public.job_applications application
  join public.job_listings job on job.id = application.job_id
  where application.id = p_application_id
  for update of application;
  if not found then
    raise exception using errcode = 'P0002', message = 'Job application not found.';
  end if;
  if v_organization_id <> auth.uid() and not public.is_admin() then
    raise exception using errcode = '42501', message = 'Only the hiring organization can update this application.';
  end if;
  if v_current_status = 'accepted' then
    raise exception using errcode = '22023', message = 'An accepted offer cannot be changed from the application review screen.';
  end if;
  if v_current_status = 'approved' and p_status <> 'approved' and exists (
    select 1 from public.job_payout_verification_payments payment
    where payment.application_id = p_application_id and payment.status in ('pending', 'initiating', 'paid')
  ) then
    raise exception using errcode = '22023', message = 'This approved offer has an active payout verification and cannot be withdrawn from review.';
  end if;

  if p_status = 'approved' and v_current_status <> 'approved' then
    select coalesce(payout_verification_deposit_kes, 0) into v_deposit
    from public.marketplace_settings where singleton = true;
    update public.job_applications
    set status = p_status, payout_verification_required_kes = coalesce(v_deposit, 0), updated_at = clock_timestamp()
    where id = p_application_id;
  else
    update public.job_applications set status = p_status, updated_at = clock_timestamp()
    where id = p_application_id;
  end if;
end;
$$;

create or replace function public.begin_job_payout_verification_checkout(
  p_application_id uuid,
  p_applicant_id uuid,
  p_phone_number text,
  p_credit_terms_accepted boolean
)
returns public.job_payout_verification_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.job_applications;
  v_existing public.job_payout_verification_payments;
  v_payment public.job_payout_verification_payments;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'Verification checkouts must be created by the payment backend.';
  end if;
  if trim(coalesce(p_phone_number, '')) !~ '^254[17][0-9]{8}$' then
    raise exception using errcode = '22023', message = 'Enter a valid Kenyan Safaricom mobile number.';
  end if;
  if p_credit_terms_accepted is distinct from true then
    raise exception using errcode = '22023', message = 'Confirm that the verification deposit will be credited toward your first payout.';
  end if;
  select * into v_application from public.job_applications where id = p_application_id for update;
  if not found or v_application.applicant_id <> p_applicant_id then
    raise exception using errcode = '42501', message = 'This job application does not belong to the signed-in applicant.';
  end if;
  if v_application.status <> 'approved' then
    raise exception using errcode = '22023', message = 'The client must approve your application before payout verification.';
  end if;
  if v_application.payout_verification_status = 'verified' then
    select * into v_existing from public.job_payout_verification_payments
    where application_id = p_application_id and status = 'paid' order by created_at desc limit 1;
    if found then return v_existing; end if;
  end if;

  update public.job_payout_verification_payments
  set status = 'expired', hold_expires_at = null, updated_at = clock_timestamp()
  where application_id = p_application_id and status in ('pending', 'initiating') and hold_expires_at <= clock_timestamp();

  if coalesce(v_application.payout_verification_required_kes, 0) <= 0 then
    raise exception using errcode = '22023', message = 'Payout verification deposits are not currently configured.';
  end if;
  select * into v_existing from public.job_payout_verification_payments
  where application_id = p_application_id and applicant_id = p_applicant_id
    and status in ('pending', 'initiating') and hold_expires_at > clock_timestamp()
  order by created_at desc limit 1;
  if found then return v_existing; end if;

  insert into public.job_payout_verification_payments (
    application_id, applicant_id, amount_kes, phone_number, hold_expires_at
  ) values (
    p_application_id, p_applicant_id, v_application.payout_verification_required_kes, p_phone_number, clock_timestamp() + interval '10 minutes'
  ) returning * into v_payment;
  update public.job_applications set payout_verification_status = 'pending', updated_at = clock_timestamp()
  where id = p_application_id;
  return v_payment;
end;
$$;

create or replace function public.claim_job_payout_verification_stk_request(p_payment_id uuid, p_claim_token uuid)
returns public.job_payout_verification_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.job_payout_verification_payments;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'M-Pesa checkouts must be claimed by the payment backend.';
  end if;
  select * into v_payment from public.job_payout_verification_payments where id = p_payment_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Payout verification checkout not found.'; end if;
  if v_payment.status <> 'pending' or v_payment.tinypesa_request_id is not null then return v_payment; end if;
  if v_payment.hold_expires_at <= clock_timestamp() then
    update public.job_payout_verification_payments set status = 'expired', hold_expires_at = null, updated_at = clock_timestamp()
    where id = p_payment_id returning * into v_payment;
    update public.job_applications set payout_verification_status = 'failed', updated_at = clock_timestamp()
    where id = v_payment.application_id and payout_verification_status <> 'verified';
    return v_payment;
  end if;
  update public.job_payout_verification_payments set status = 'initiating', stk_claim_token = p_claim_token, updated_at = clock_timestamp()
  where id = p_payment_id returning * into v_payment;
  return v_payment;
end;
$$;

create or replace function public.record_job_payout_verification_result(
  p_tinypesa_id text,
  p_external_reference text,
  p_result_code integer,
  p_amount_kes integer,
  p_receipt text,
  p_phone_number text,
  p_callback_payload jsonb
)
returns public.job_payout_verification_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.job_payout_verification_payments;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'TinyPesa callbacks must be processed by the payment backend.';
  end if;
  select * into v_payment from public.job_payout_verification_payments
  where provider_external_reference = p_external_reference for update;
  if not found then raise exception using errcode = 'P0002', message = 'Payout verification checkout not found.'; end if;
  if v_payment.tinypesa_request_id is not null and v_payment.tinypesa_request_id is distinct from p_tinypesa_id then
    raise exception using errcode = '22023', message = 'TinyPesa request ID does not match this checkout.';
  end if;
  if v_payment.status = 'paid' then return v_payment; end if;
  if coalesce(p_result_code, 1) <> 0 then
    update public.job_payout_verification_payments
    set status = 'failed', tinypesa_request_id = p_tinypesa_id,
        failure_reason = left(coalesce(p_callback_payload #>> '{webhook,Body,stkCallback,ResultDesc}', 'M-Pesa payment was not completed.'), 1000),
        callback_payload = p_callback_payload, hold_expires_at = null, updated_at = clock_timestamp()
    where id = v_payment.id returning * into v_payment;
    update public.job_applications set payout_verification_status = 'failed', updated_at = clock_timestamp()
    where id = v_payment.application_id and payout_verification_status <> 'verified';
    return v_payment;
  end if;
  if p_amount_kes is distinct from v_payment.amount_kes
    or p_phone_number is distinct from v_payment.phone_number
    or coalesce(trim(p_receipt), '') = '' then
    update public.job_payout_verification_payments
    set status = 'failed', tinypesa_request_id = p_tinypesa_id,
        failure_reason = 'The confirmed amount, sender phone, or receipt did not match this verification request.',
        callback_payload = p_callback_payload, hold_expires_at = null, updated_at = clock_timestamp()
    where id = v_payment.id returning * into v_payment;
    update public.job_applications set payout_verification_status = 'failed', updated_at = clock_timestamp()
    where id = v_payment.application_id and payout_verification_status <> 'verified';
    return v_payment;
  end if;

  update public.job_payout_verification_payments
  set status = 'paid', tinypesa_request_id = p_tinypesa_id, mpesa_receipt = p_receipt,
      callback_payload = p_callback_payload, hold_expires_at = null, updated_at = clock_timestamp()
  where id = v_payment.id returning * into v_payment;
  update public.job_applications
  set payout_verification_status = 'verified', payout_verified_phone = v_payment.phone_number,
      payout_verified_at = clock_timestamp(), payout_verification_credit_kes = v_payment.amount_kes,
      updated_at = clock_timestamp()
  where id = v_payment.application_id and applicant_id = v_payment.applicant_id and status = 'approved';
  if not found then
    update public.job_payout_verification_payments set status = 'failed', failure_reason = 'Application approval changed before verification completed.'
    where id = v_payment.id returning * into v_payment;
  end if;
  return v_payment;
end;
$$;

create or replace function public.accept_job_offer(p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.job_applications;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'Sign in to accept the offer.'; end if;
  select * into v_application from public.job_applications where id = p_application_id for update;
  if not found or v_application.applicant_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'This offer does not belong to your account.';
  end if;
  if v_application.status <> 'approved' then raise exception using errcode = '22023', message = 'This offer is not awaiting your acceptance.'; end if;
  if coalesce(v_application.payout_verification_required_kes, 0) > 0 and (
    v_application.payout_verification_status <> 'verified'
    or v_application.payout_verification_credit_kes < v_application.payout_verification_required_kes
  ) then
    raise exception using errcode = '22023', message = 'Verify your M-Pesa payout phone before accepting this offer.';
  end if;
  update public.job_applications set status = 'accepted', updated_at = clock_timestamp()
  where id = p_application_id;
end;
$$;

revoke all on function public.begin_job_payout_verification_checkout(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.begin_job_payout_verification_checkout(uuid, uuid, text, boolean) to service_role;
revoke all on function public.claim_job_payout_verification_stk_request(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_job_payout_verification_stk_request(uuid, uuid) to service_role;
revoke all on function public.record_job_payout_verification_result(text, text, integer, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_job_payout_verification_result(text, text, integer, integer, text, text, jsonb) to service_role;
revoke all on function public.accept_job_offer(uuid) from public, anon;
grant execute on function public.accept_job_offer(uuid) to authenticated;

notify pgrst, 'reload schema';

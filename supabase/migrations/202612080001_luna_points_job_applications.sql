create table if not exists public.luna_point_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  updated_at timestamptz not null default pg_catalog.clock_timestamp()
);

create table if not exists public.luna_point_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  points integer not null default 50 check (points = 50),
  price_usd numeric(8, 2) not null default 0.50 check (price_usd = 0.50),
  amount_kes integer not null check (amount_kes > 0),
  exchange_rate numeric(12, 6) not null check (exchange_rate > 0),
  exchange_rate_source text not null,
  exchange_rate_at timestamptz not null,
  phone_number text not null,
  status text not null default 'pending'
    check (status in ('pending', 'initiating', 'paid', 'failed', 'expired')),
  hold_expires_at timestamptz not null default (pg_catalog.clock_timestamp() + interval '10 minutes'),
  stk_claim_token uuid,
  provider_external_reference text unique,
  tinypesa_request_id text unique,
  mpesa_receipt text,
  failure_reason text,
  callback_payload jsonb,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  updated_at timestamptz not null default pg_catalog.clock_timestamp()
);

create unique index if not exists luna_point_purchases_one_active_per_user_idx
  on public.luna_point_purchases(user_id)
  where status in ('pending', 'initiating');
create index if not exists luna_point_purchases_user_created_idx
  on public.luna_point_purchases(user_id, created_at desc);

create table if not exists public.luna_point_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check (amount <> 0),
  balance_after integer not null check (balance_after >= 0),
  entry_type text not null
    check (entry_type in ('purchase', 'application_spend', 'application_refund')),
  reference_id uuid,
  description text not null,
  created_at timestamptz not null default pg_catalog.clock_timestamp()
);

create unique index if not exists luna_point_ledger_purchase_ref_idx
  on public.luna_point_ledger(reference_id)
  where entry_type = 'purchase';
create index if not exists luna_point_ledger_user_created_idx
  on public.luna_point_ledger(user_id, created_at desc);

alter table public.job_applications
  add column if not exists luna_points_spent integer not null default 0
    check (luna_points_spent >= 0),
  add column if not exists luna_points_refunded_at timestamptz;

alter table public.job_applications
  drop constraint if exists job_applications_status_check;
alter table public.job_applications
  add constraint job_applications_status_check
  check (status in ('submitted', 'reviewing', 'shortlisted', 'approved', 'accepted', 'declined', 'rejected', 'withdrawn'));

alter table public.luna_point_accounts enable row level security;
alter table public.luna_point_purchases enable row level security;
alter table public.luna_point_ledger enable row level security;

revoke all on public.luna_point_accounts from anon, authenticated;
revoke all on public.luna_point_purchases from anon, authenticated;
revoke all on public.luna_point_ledger from anon, authenticated;
grant select on public.luna_point_accounts, public.luna_point_purchases, public.luna_point_ledger to authenticated;
grant all on public.luna_point_accounts, public.luna_point_purchases, public.luna_point_ledger to service_role;

drop policy if exists "users read their own Luna Point account" on public.luna_point_accounts;
create policy "users read their own Luna Point account"
  on public.luna_point_accounts for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "users read their own Luna Point purchases" on public.luna_point_purchases;
create policy "users read their own Luna Point purchases"
  on public.luna_point_purchases for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "users read their own Luna Point ledger" on public.luna_point_ledger;
create policy "users read their own Luna Point ledger"
  on public.luna_point_ledger for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "testers apply to published jobs" on public.job_applications;
revoke insert on public.job_applications from authenticated;

create or replace function public.get_my_luna_points()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to view your Luna Points.';
  end if;

  insert into public.luna_point_accounts(user_id)
  values (auth.uid())
  on conflict (user_id) do nothing;

  select balance into v_balance
  from public.luna_point_accounts
  where user_id = auth.uid();
  return v_balance;
end;
$$;

revoke all on function public.get_my_luna_points() from public, anon;
grant execute on function public.get_my_luna_points() to authenticated;

create or replace function public.apply_for_job_with_luna_points(
  p_job_id uuid,
  p_candidate_name text,
  p_candidate_email text,
  p_cover_letter text,
  p_resume_url text
)
returns public.job_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.job_listings;
  v_application public.job_applications;
  v_balance integer;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to apply for a job.';
  end if;
  if not exists (
    select 1 from public.profiles profile
    where profile.id = auth.uid() and profile.role = 'tester'
  ) then
    raise exception using errcode = '42501', message = 'Only freelancer accounts can apply for jobs.';
  end if;
  if char_length(btrim(coalesce(p_candidate_name, ''))) not between 1 and 120
    or char_length(btrim(coalesce(p_candidate_email, ''))) not between 3 and 254
    or char_length(btrim(coalesce(p_cover_letter, ''))) not between 20 and 6000
    or char_length(coalesce(p_resume_url, '')) > 2048 then
    raise exception using errcode = '22023', message = 'Complete your name, email, and cover letter before applying.';
  end if;

  select * into v_job
  from public.job_listings
  where id = p_job_id
  for update;
  if not found or v_job.status <> 'published'
    or (v_job.application_deadline is not null and v_job.application_deadline < current_date) then
    raise exception using errcode = '22023', message = 'This job is no longer accepting applications.';
  end if;

  insert into public.luna_point_accounts(user_id)
  values (auth.uid())
  on conflict (user_id) do nothing;
  select balance into v_balance
  from public.luna_point_accounts
  where user_id = auth.uid()
  for update;
  if v_balance < 10 then
    raise exception using errcode = 'P0001', message = 'You need 10 Luna Points to apply. Buy a 50-point pack to continue.';
  end if;

  select * into v_application
  from public.job_applications
  where job_id = p_job_id and applicant_id = auth.uid()
  for update;

  if found then
    if v_application.status <> 'withdrawn' then
      raise exception using errcode = '23505', message = 'You have already applied for this job.';
    end if;
    update public.job_applications
    set candidate_name = btrim(p_candidate_name),
        candidate_email = btrim(p_candidate_email),
        cover_letter = btrim(p_cover_letter),
        resume_url = nullif(btrim(coalesce(p_resume_url, '')), ''),
        status = 'submitted',
        luna_points_spent = 10,
        luna_points_refunded_at = null,
        updated_at = pg_catalog.clock_timestamp()
    where id = v_application.id
    returning * into v_application;
  else
    insert into public.job_applications(
      job_id, applicant_id, candidate_name, candidate_email, cover_letter, resume_url, status, luna_points_spent
    ) values (
      p_job_id, auth.uid(), btrim(p_candidate_name), btrim(p_candidate_email), btrim(p_cover_letter),
      nullif(btrim(coalesce(p_resume_url, '')), ''), 'submitted', 10
    )
    returning * into v_application;
  end if;

  update public.luna_point_accounts
  set balance = balance - 10, updated_at = pg_catalog.clock_timestamp()
  where user_id = auth.uid()
  returning balance into v_balance;

  insert into public.luna_point_ledger(user_id, amount, balance_after, entry_type, reference_id, description)
  values (
    auth.uid(), -10, v_balance, 'application_spend', v_application.id,
    'Applied to ' || v_job.title
  );
  return v_application;
end;
$$;

revoke all on function public.apply_for_job_with_luna_points(uuid, text, text, text, text) from public, anon;
grant execute on function public.apply_for_job_with_luna_points(uuid, text, text, text, text) to authenticated;

create or replace function public.update_job_application_status(
  p_application_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_job_status text;
  v_current_status text;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to review job applications.';
  end if;
  if p_status is null or p_status not in ('reviewing', 'shortlisted', 'approved', 'rejected') then
    raise exception using errcode = '22023', message = 'Choose a valid application status.';
  end if;

  select job.organization_id, job.status, application.status
    into v_organization_id, v_job_status, v_current_status
  from public.job_applications as application
  join public.job_listings as job on job.id = application.job_id
  where application.id = p_application_id
  for update of application;

  if not found then
    raise exception using errcode = 'P0002', message = 'Job application not found.';
  end if;
  if v_organization_id is distinct from auth.uid() and not public.is_admin() then
    raise exception using errcode = '42501', message = 'Only the hiring organization can update this application.';
  end if;
  if v_job_status <> 'published' or v_current_status in ('accepted', 'declined', 'withdrawn') then
    raise exception using errcode = '22023', message = 'This application can no longer be changed.';
  end if;

  update public.job_applications
  set status = p_status,
      payout_verification_required_kes = 0,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_application_id;
end;
$$;

revoke all on function public.update_job_application_status(uuid, text) from public, anon;
grant execute on function public.update_job_application_status(uuid, text) to authenticated;

create or replace function public.refund_luna_points_for_job_application(
  p_application_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.job_applications;
  v_balance integer;
begin
  select * into v_application
  from public.job_applications
  where id = p_application_id
  for update;
  if not found or v_application.luna_points_spent <= 0 or v_application.luna_points_refunded_at is not null then
    return false;
  end if;

  insert into public.luna_point_accounts(user_id)
  values (v_application.applicant_id)
  on conflict (user_id) do nothing;
  update public.luna_point_accounts
  set balance = balance + v_application.luna_points_spent,
      updated_at = pg_catalog.clock_timestamp()
  where user_id = v_application.applicant_id
  returning balance into v_balance;

  update public.job_applications
  set luna_points_refunded_at = pg_catalog.clock_timestamp(),
      updated_at = pg_catalog.clock_timestamp()
  where id = p_application_id;

  insert into public.luna_point_ledger(user_id, amount, balance_after, entry_type, reference_id, description)
  values (
    v_application.applicant_id, v_application.luna_points_spent, v_balance, 'application_refund',
    v_application.id, left(coalesce(p_reason, 'Application points refunded'), 240)
  );
  return true;
end;
$$;

revoke all on function public.refund_luna_points_for_job_application(uuid, text) from public, anon, authenticated;

create or replace function public.withdraw_job_application_with_luna_points(p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.job_applications;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to withdraw your application.';
  end if;
  select * into v_application
  from public.job_applications
  where id = p_application_id
  for update;
  if not found or v_application.applicant_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'This application does not belong to your account.';
  end if;
  if v_application.status <> 'submitted' then
    raise exception using errcode = '22023', message = 'You can only withdraw an application before the organization starts its review.';
  end if;

  update public.job_applications
  set status = 'withdrawn', updated_at = pg_catalog.clock_timestamp()
  where id = p_application_id;
  perform public.refund_luna_points_for_job_application(p_application_id, 'Application withdrawn before review');
end;
$$;

revoke all on function public.withdraw_job_application_with_luna_points(uuid) from public, anon;
grant execute on function public.withdraw_job_application_with_luna_points(uuid) to authenticated;

create or replace function public.refund_luna_points_when_job_closes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application_id uuid;
begin
  if tg_op = 'DELETE' then
    for v_application_id in
      select id from public.job_applications where job_id = old.id
    loop
      perform public.refund_luna_points_for_job_application(v_application_id, 'Job listing cancelled');
      update public.job_applications
      set status = 'withdrawn', updated_at = pg_catalog.clock_timestamp()
      where id = v_application_id and status in ('submitted', 'reviewing', 'shortlisted', 'approved');
    end loop;
    return old;
  end if;

  if old.status is distinct from new.status and new.status = 'closed' then
    for v_application_id in
      select id from public.job_applications where job_id = new.id
    loop
      perform public.refund_luna_points_for_job_application(v_application_id, 'Job listing closed or cancelled');
      update public.job_applications
      set status = 'withdrawn', updated_at = pg_catalog.clock_timestamp()
      where id = v_application_id and status in ('submitted', 'reviewing', 'shortlisted', 'approved');
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists job_listings_refund_luna_points_on_close on public.job_listings;
create trigger job_listings_refund_luna_points_on_close
  after update of status on public.job_listings
  for each row execute function public.refund_luna_points_when_job_closes();
drop trigger if exists job_listings_refund_luna_points_on_delete on public.job_listings;
create trigger job_listings_refund_luna_points_on_delete
  before delete on public.job_listings
  for each row execute function public.refund_luna_points_when_job_closes();

create or replace function public.begin_luna_point_purchase(
  p_user_id uuid,
  p_amount_kes integer,
  p_exchange_rate numeric,
  p_exchange_rate_source text,
  p_exchange_rate_at timestamptz,
  p_phone_number text
)
returns public.luna_point_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
begin
  insert into public.luna_point_accounts(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
  perform 1
  from public.luna_point_accounts
  where user_id = p_user_id
  for update;

  update public.luna_point_purchases
  set status = 'expired', updated_at = pg_catalog.clock_timestamp()
  where user_id = p_user_id and status in ('pending', 'initiating') and hold_expires_at <= pg_catalog.clock_timestamp();
  select * into v_purchase
  from public.luna_point_purchases
  where user_id = p_user_id and status in ('pending', 'initiating')
  limit 1
  for update;
  if found then return v_purchase; end if;

  insert into public.luna_point_purchases(
    user_id, amount_kes, exchange_rate, exchange_rate_source, exchange_rate_at, phone_number
  ) values (
    p_user_id, p_amount_kes, p_exchange_rate, left(p_exchange_rate_source, 120), p_exchange_rate_at, p_phone_number
  )
  returning * into v_purchase;
  return v_purchase;
end;
$$;

create or replace function public.claim_luna_point_purchase_stk(p_purchase_id uuid, p_claim_token uuid)
returns public.luna_point_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
begin
  update public.luna_point_purchases
  set status = 'initiating',
      stk_claim_token = p_claim_token,
      provider_external_reference = 'LP' || replace(id::text, '-', ''),
      updated_at = pg_catalog.clock_timestamp()
  where id = p_purchase_id and status = 'pending' and stk_claim_token is null
  returning * into v_purchase;
  if found then return v_purchase; end if;
  select * into v_purchase from public.luna_point_purchases where id = p_purchase_id;
  return v_purchase;
end;
$$;

create or replace function public.record_luna_point_purchase_result(
  p_purchase_id uuid,
  p_tinypesa_id text,
  p_result_code integer,
  p_amount_kes integer,
  p_receipt text,
  p_callback_payload jsonb
)
returns public.luna_point_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
  v_balance integer;
begin
  select * into v_purchase from public.luna_point_purchases where id = p_purchase_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Luna Points purchase was not found.';
  end if;
  if v_purchase.tinypesa_request_id is not null and v_purchase.tinypesa_request_id <> p_tinypesa_id then
    raise exception using errcode = '22023', message = 'TinyPesa request does not match this Luna Points purchase.';
  end if;
  if v_purchase.amount_kes <> p_amount_kes then
    raise exception using errcode = '22023', message = 'TinyPesa amount does not match this Luna Points purchase.';
  end if;
  if v_purchase.status = 'paid' then return v_purchase; end if;

  update public.luna_point_purchases
  set tinypesa_request_id = p_tinypesa_id,
      status = case when p_result_code = 0 then 'paid' else 'failed' end,
      mpesa_receipt = nullif(left(coalesce(p_receipt, ''), 80), ''),
      failure_reason = case when p_result_code = 0 then null else 'M-Pesa payment was not completed.' end,
      callback_payload = p_callback_payload,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_purchase_id
  returning * into v_purchase;

  if v_purchase.status = 'paid' then
    insert into public.luna_point_accounts(user_id)
    values (v_purchase.user_id)
    on conflict (user_id) do nothing;
    update public.luna_point_accounts
    set balance = balance + v_purchase.points, updated_at = pg_catalog.clock_timestamp()
    where user_id = v_purchase.user_id
    returning balance into v_balance;
    insert into public.luna_point_ledger(user_id, amount, balance_after, entry_type, reference_id, description)
    values (
      v_purchase.user_id, v_purchase.points, v_balance, 'purchase', v_purchase.id,
      'Purchased 50 Luna Points for USD 0.50'
    )
    on conflict (reference_id) where entry_type = 'purchase' do nothing;
  end if;
  return v_purchase;
end;
$$;

revoke all on function public.begin_luna_point_purchase(uuid, integer, numeric, text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.claim_luna_point_purchase_stk(uuid, uuid) from public, anon, authenticated;
revoke all on function public.record_luna_point_purchase_result(uuid, text, integer, integer, text, jsonb) from public, anon, authenticated;
grant execute on function public.begin_luna_point_purchase(uuid, integer, numeric, text, timestamptz, text) to service_role;
grant execute on function public.claim_luna_point_purchase_stk(uuid, uuid) to service_role;
grant execute on function public.record_luna_point_purchase_result(uuid, text, integer, integer, text, jsonb) to service_role;

notify pgrst, 'reload schema';

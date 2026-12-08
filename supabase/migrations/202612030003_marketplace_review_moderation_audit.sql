-- Phase 12: audited marketplace review-report moderation.

alter table public.marketplace_review_reports
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists admin_reason text;

create index if not exists marketplace_review_reports_open_created_idx
  on public.marketplace_review_reports (created_at asc)
  where status = 'open';

create table if not exists public.marketplace_admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id) on delete restrict,
  action text not null,
  target_type text not null,
  target_id uuid not null,
  previous_value jsonb not null default '{}'::jsonb,
  new_value jsonb not null default '{}'::jsonb,
  reason text not null check (char_length(trim(reason)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists marketplace_admin_audit_log_created_idx
  on public.marketplace_admin_audit_log (created_at desc);
create index if not exists marketplace_admin_audit_log_target_idx
  on public.marketplace_admin_audit_log (target_type, target_id, created_at desc);

alter table public.marketplace_admin_audit_log enable row level security;
revoke all on public.marketplace_admin_audit_log from anon, authenticated;
grant select on public.marketplace_admin_audit_log to authenticated;

drop policy if exists "marketplace super admins read audit log" on public.marketplace_admin_audit_log;
create policy "marketplace super admins read audit log"
  on public.marketplace_admin_audit_log for select to authenticated
  using (public.is_marketplace_super_admin());

create or replace function public.record_marketplace_admin_audit(
  p_action text,
  p_target_type text,
  p_target_id uuid,
  p_previous_value jsonb,
  p_new_value jsonb,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_audit_id uuid;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if nullif(trim(coalesce(p_action, '')), '') is null
    or nullif(trim(coalesce(p_target_type, '')), '') is null
    or p_target_id is null
    or char_length(trim(coalesce(p_reason, ''))) not between 1 and 2000 then
    raise exception using errcode = '22023', message = 'Valid audit details and a reason are required.';
  end if;

  insert into public.marketplace_admin_audit_log (
    actor_id, action, target_type, target_id, previous_value, new_value, reason
  )
  values (
    auth.uid(),
    trim(p_action),
    trim(p_target_type),
    p_target_id,
    coalesce(p_previous_value, '{}'::jsonb),
    coalesce(p_new_value, '{}'::jsonb),
    trim(p_reason)
  )
  returning id into v_audit_id;

  return v_audit_id;
end;
$$;

create or replace function public.list_marketplace_review_reports(
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  review_id uuid,
  reporter_id uuid,
  report_reason text,
  report_status text,
  reported_at timestamptz,
  service_title text,
  rating integer,
  review_body text,
  review_status text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;

  return query
  select
    report.id,
    report.review_id,
    report.reporter_id,
    report.reason,
    report.status,
    report.created_at,
    coalesce(service.title, 'Removed service'),
    review.rating,
    review.review_body,
    review.status
  from public.marketplace_review_reports as report
  join public.marketplace_reviews as review on review.id = report.review_id
  left join public.freelancer_services as service on service.id = review.service_id
  where report.status = 'open'
  order by report.created_at asc, report.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.get_marketplace_admin_audit_log(p_limit integer default 50)
returns table (
  id uuid,
  actor_id uuid,
  action text,
  target_type text,
  target_id uuid,
  previous_value jsonb,
  new_value jsonb,
  reason text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;

  return query
  select
    audit.id,
    audit.actor_id,
    audit.action,
    audit.target_type,
    audit.target_id,
    audit.previous_value,
    audit.new_value,
    audit.reason,
    audit.created_at
  from public.marketplace_admin_audit_log as audit
  order by audit.created_at desc, audit.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
end;
$$;

create or replace function public.admin_moderate_marketplace_review_report(
  p_report_id uuid,
  p_decision text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.marketplace_review_reports;
  v_review public.marketplace_reviews;
  v_report_status text;
  v_review_status text;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if p_decision is null or p_decision not in ('hide_review', 'dismiss_report') then
    raise exception using errcode = '22023', message = 'Choose a valid moderation decision.';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'Provide a moderation reason between 10 and 2,000 characters.';
  end if;

  select *
  into v_report
  from public.marketplace_review_reports as report
  where report.id = p_report_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Review report not found.';
  end if;
  if v_report.status <> 'open' then
    raise exception using errcode = '55000', message = 'This review report has already been handled.';
  end if;

  select *
  into v_review
  from public.marketplace_reviews as review
  where review.id = v_report.review_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Reported review not found.';
  end if;

  v_report_status := case when p_decision = 'hide_review' then 'reviewed' else 'dismissed' end;
  v_review_status := case when p_decision = 'hide_review' then 'hidden' else v_review.status end;

  if p_decision = 'hide_review' then
    update public.marketplace_reviews
    set status = 'hidden', updated_at = clock_timestamp()
    where id = v_review.id;
  end if;

  update public.marketplace_review_reports
  set status = v_report_status,
      reviewed_by = auth.uid(),
      reviewed_at = clock_timestamp(),
      admin_reason = trim(p_reason)
  where id = v_report.id;

  perform public.record_marketplace_admin_audit(
    case when p_decision = 'hide_review' then 'review_report_hidden' else 'review_report_dismissed' end,
    'marketplace_review_report',
    v_report.id,
    jsonb_build_object('report_status', v_report.status, 'review_status', v_review.status),
    jsonb_build_object('report_status', v_report_status, 'review_status', v_review_status),
    p_reason
  );

  return v_report.id;
end;
$$;

create or replace function public.set_marketplace_review_visibility(
  p_review_id uuid,
  p_status text
)
returns public.marketplace_reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.marketplace_reviews;
  v_previous_status text;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if p_status is null or p_status not in ('published', 'hidden') then
    raise exception using errcode = '22023', message = 'Invalid review visibility.';
  end if;

  select *
  into v_review
  from public.marketplace_reviews as review
  where review.id = p_review_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Review not found.';
  end if;

  v_previous_status := v_review.status;
  update public.marketplace_reviews
  set status = p_status, updated_at = clock_timestamp()
  where id = v_review.id
  returning * into v_review;

  perform public.record_marketplace_admin_audit(
    'review_visibility_changed',
    'marketplace_review',
    v_review.id,
    jsonb_build_object('status', v_previous_status),
    jsonb_build_object('status', v_review.status),
    'Review visibility changed through the administrator visibility control.'
  );

  return v_review;
end;
$$;

create or replace function public.report_marketplace_review(
  p_review_id uuid,
  p_reason text
)
returns public.marketplace_review_reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.marketplace_review_reports;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 1000 then raise exception 'Report reason must be between 10 and 1,000 characters'; end if;
  insert into public.marketplace_review_reports(review_id, reporter_id, reason)
  values (p_review_id, auth.uid(), trim(p_reason))
  on conflict (review_id, reporter_id) do update
    set reason = excluded.reason,
        status = 'open',
        reviewed_by = null,
        reviewed_at = null,
        admin_reason = null
  returning * into v_report;
  return v_report;
end;
$$;

revoke all on function public.record_marketplace_admin_audit(text, text, uuid, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.list_marketplace_review_reports(integer, integer) from public, anon, authenticated;
grant execute on function public.list_marketplace_review_reports(integer, integer) to authenticated;
revoke all on function public.get_marketplace_admin_audit_log(integer) from public, anon, authenticated;
grant execute on function public.get_marketplace_admin_audit_log(integer) to authenticated;
revoke all on function public.admin_moderate_marketplace_review_report(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_moderate_marketplace_review_report(uuid, text, text) to authenticated;
revoke all on function public.set_marketplace_review_visibility(uuid, text) from public, anon, authenticated;
grant execute on function public.set_marketplace_review_visibility(uuid, text) to authenticated;
revoke all on function public.report_marketplace_review(uuid, text) from public, anon, authenticated;
grant execute on function public.report_marketplace_review(uuid, text) to authenticated;

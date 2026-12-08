-- Phase 12: audited service reports, seller controls, catalog tools, and operations.

create table if not exists public.marketplace_service_reports (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.freelancer_services(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete restrict,
  reason text not null check (char_length(trim(reason)) between 10 and 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  admin_reason text,
  created_at timestamptz not null default now(),
  unique (service_id, reporter_id)
);

create index if not exists marketplace_service_reports_open_created_idx
  on public.marketplace_service_reports (created_at asc, id)
  where status = 'open';

alter table public.marketplace_service_reports enable row level security;
revoke all on public.marketplace_service_reports from anon, authenticated;
grant select on public.marketplace_service_reports to authenticated;

create or replace function public.report_marketplace_service(p_service_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_report_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before reporting a service.';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 1000 then
    raise exception using errcode = '22023', message = 'Report reason must be between 10 and 1,000 characters.';
  end if;
  if not exists (
    select 1
    from public.freelancer_services as service
    where service.id = p_service_id
      and service.status = 'published'
      and service.seller_id <> v_user_id
  ) then
    raise exception using errcode = 'P0002', message = 'This service cannot be reported.';
  end if;

  insert into public.marketplace_service_reports (service_id, reporter_id, reason)
  values (p_service_id, v_user_id, trim(p_reason))
  on conflict (service_id, reporter_id) do update
    set reason = excluded.reason,
        status = 'open',
        reviewed_by = null,
        reviewed_at = null,
        admin_reason = null
  returning id into v_report_id;
  return v_report_id;
end;
$$;

create or replace function public.list_marketplace_service_reports(p_limit integer default 50, p_offset integer default 0)
returns table (
  report_id uuid,
  service_id uuid,
  reporter_id uuid,
  report_reason text,
  reported_at timestamptz,
  service_title text,
  service_description text,
  service_category text,
  service_status text,
  seller_id uuid,
  seller_name text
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
    service.id,
    report.reporter_id,
    report.reason,
    report.created_at,
    service.title,
    service.description,
    service.category,
    service.status,
    service.seller_id,
    coalesce(nullif(trim(seller.name), ''), 'Freelancer')
  from public.marketplace_service_reports as report
  join public.freelancer_services as service on service.id = report.service_id
  join public.profiles as seller on seller.id = service.seller_id
  where report.status = 'open'
  order by report.created_at asc, report.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_moderate_marketplace_service_report(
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
  v_report public.marketplace_service_reports;
  v_service public.freelancer_services;
  v_report_status text;
  v_service_status text;
  v_moderation_status text;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if p_decision is null or p_decision not in ('hide_service', 'dismiss_report') then
    raise exception using errcode = '22023', message = 'Choose a valid service report decision.';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'Provide an administrator reason between 10 and 2,000 characters.';
  end if;

  select * into v_report
  from public.marketplace_service_reports
  where id = p_report_id
  for update;
  if not found or v_report.status <> 'open' then
    raise exception using errcode = '55000', message = 'This service report is no longer open.';
  end if;

  select * into v_service
  from public.freelancer_services
  where id = v_report.service_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Reported service not found.';
  end if;

  v_service_status := v_service.status;
  v_moderation_status := v_service.moderation_status;
  if p_decision = 'hide_service' then
    update public.freelancer_services
    set status = 'draft',
        moderation_status = 'rejected',
        moderated_by = auth.uid(),
        moderated_at = clock_timestamp(),
        moderation_reason = trim(p_reason),
        updated_at = clock_timestamp()
    where id = v_service.id;
  end if;

  v_report_status := case when p_decision = 'hide_service' then 'reviewed' else 'dismissed' end;
  update public.marketplace_service_reports
  set status = v_report_status,
      reviewed_by = auth.uid(),
      reviewed_at = clock_timestamp(),
      admin_reason = trim(p_reason)
  where id = v_report.id;

  perform public.record_marketplace_admin_audit(
    case when p_decision = 'hide_service' then 'service_report_hidden' else 'service_report_dismissed' end,
    'marketplace_service_report',
    v_report.id,
    jsonb_build_object('report_status', v_report.status, 'service_status', v_service_status, 'moderation_status', v_moderation_status),
    jsonb_build_object(
      'report_status', v_report_status,
      'service_status', case when p_decision = 'hide_service' then 'draft' else v_service_status end,
      'moderation_status', case when p_decision = 'hide_service' then 'rejected' else v_moderation_status end
    ),
    p_reason
  );
  return v_report.id;
end;
$$;

create table if not exists public.marketplace_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists marketplace_categories_name_lower_idx
  on public.marketplace_categories (lower(name));

insert into public.marketplace_categories (name) values
  ('Software QA'),
  ('Web Development'),
  ('AI Evaluation'),
  ('Voice & Data Collection'),
  ('UX Research'),
  ('Graphics & Design'),
  ('Digital Marketing'),
  ('Writing & Translation'),
  ('Video & Animation'),
  ('Business')
on conflict do nothing;

alter table public.marketplace_categories enable row level security;
revoke all on public.marketplace_categories from anon, authenticated;
grant select on public.marketplace_categories to anon, authenticated;

create or replace function public.list_public_marketplace_categories()
returns table (category_id uuid, category_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select category.id, category.name
  from public.marketplace_categories as category
  where category.is_active
  order by category.name;
$$;

create or replace function public.list_admin_marketplace_categories()
returns table (category_id uuid, category_name text, is_active boolean, service_count bigint)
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
  select category.id, category.name, category.is_active,
    (select count(*) from public.freelancer_services service where service.category = category.name)
  from public.marketplace_categories category
  order by category.name;
end;
$$;

create or replace function public.admin_upsert_marketplace_category(
  p_category_id uuid,
  p_name text,
  p_is_active boolean,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category public.marketplace_categories;
  v_old_name text;
  v_old_active boolean;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 80 or p_is_active is null then
    raise exception using errcode = '22023', message = 'Enter a category name and active status.';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'Provide an administrator reason between 10 and 2,000 characters.';
  end if;

  if p_category_id is null then
    insert into public.marketplace_categories (name, is_active)
    values (trim(p_name), p_is_active)
    returning * into v_category;
    perform public.record_marketplace_admin_audit(
      'marketplace_category_created', 'marketplace_category', v_category.id,
      '{}'::jsonb, jsonb_build_object('name', v_category.name, 'is_active', v_category.is_active), p_reason
    );
    return v_category.id;
  end if;

  select * into v_category
  from public.marketplace_categories
  where id = p_category_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Marketplace category not found.';
  end if;
  v_old_name := v_category.name;
  v_old_active := v_category.is_active;
  if v_category.is_active and not p_is_active
    and (select count(*) from public.marketplace_categories where is_active) <= 1 then
    raise exception using errcode = '55000', message = 'At least one marketplace category must remain active.';
  end if;

  update public.marketplace_categories
  set name = trim(p_name), is_active = p_is_active, updated_at = clock_timestamp()
  where id = p_category_id
  returning * into v_category;

  if v_old_name <> v_category.name then
    update public.freelancer_services
    set category = v_category.name, updated_at = clock_timestamp()
    where category = v_old_name;
  end if;

  perform public.record_marketplace_admin_audit(
    'marketplace_category_updated', 'marketplace_category', v_category.id,
    jsonb_build_object('name', v_old_name, 'is_active', v_old_active),
    jsonb_build_object('name', v_category.name, 'is_active', v_category.is_active),
    p_reason
  );
  return v_category.id;
end;
$$;

alter table public.marketplace_seller_profiles
  add column if not exists seller_level_override text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.marketplace_seller_profiles'::regclass
      and conname = 'marketplace_seller_profiles_level_override_check'
  ) then
    alter table public.marketplace_seller_profiles
      add constraint marketplace_seller_profiles_level_override_check
      check (
        seller_level_override is null
        or seller_level_override in ('New Seller', 'Rising Seller', 'Top Rated', 'Expert Seller')
      );
  end if;
end;
$$;

create or replace function public.refresh_marketplace_seller_profile(p_seller_id uuid)
returns public.marketplace_seller_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.marketplace_seller_profiles;
  v_profile_name text;
  v_slug text;
  v_completed integer;
  v_rating numeric;
  v_cancellations integer;
  v_level text;
  v_level_override text;
begin
  select count(*)::integer into v_completed
  from public.marketplace_orders
  where seller_id = p_seller_id and status = 'completed';

  select round(avg(review.rating), 2)
  into v_rating
  from public.marketplace_reviews as review
  where review.seller_id = p_seller_id and review.status = 'published';

  select count(*)::integer into v_cancellations
  from public.marketplace_orders
  where seller_id = p_seller_id and status = 'cancelled';

  select seller_level_override into v_level_override
  from public.marketplace_seller_profiles
  where seller_id = p_seller_id;

  v_level := 'New Seller';
  if v_completed >= 50 and coalesce(v_rating, 0) >= 4.8 then
    v_level := 'Expert Seller';
  elsif v_completed >= 20 and coalesce(v_rating, 0) >= 4.7 then
    v_level := 'Top Rated';
  elsif v_completed >= 5 then
    v_level := 'Rising Seller';
  end if;

  select coalesce(nullif(btrim(profile.name), ''), 'freelancer')
  into v_profile_name
  from public.profiles as profile
  where profile.id = p_seller_id;
  v_slug := lower(regexp_replace(v_profile_name, '[^a-zA-Z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);
  if v_slug = '' then v_slug := 'freelancer'; end if;
  v_slug := v_slug || '-' || left(replace(p_seller_id::text, '-', ''), 8);

  insert into public.marketplace_seller_profiles as current_profile (
    seller_id, public_slug, completed_order_count, average_rating,
    cancellation_count, seller_level, seller_level_override
  ) values (
    p_seller_id, v_slug, v_completed, v_rating, v_cancellations,
    coalesce(v_level_override, v_level), v_level_override
  )
  on conflict (seller_id) do update set
    completed_order_count = excluded.completed_order_count,
    average_rating = excluded.average_rating,
    cancellation_count = excluded.cancellation_count,
    seller_level = coalesce(current_profile.seller_level_override, excluded.seller_level),
    updated_at = clock_timestamp()
  returning * into v_profile;
  return v_profile;
end;
$$;

do $$
declare
  v_seller record;
begin
  for v_seller in
    select profile.id
    from public.profiles as profile
    where profile.role = 'tester'
  loop
    perform public.refresh_marketplace_seller_profile(v_seller.id);
  end loop;
end;
$$;

create or replace function public.list_admin_marketplace_sellers(p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns table (
  seller_id uuid,
  seller_name text,
  seller_email text,
  verified_identity boolean,
  verified_skills boolean,
  moderation_status text,
  seller_level text,
  seller_level_override text,
  completed_order_count integer,
  average_rating numeric,
  cancellation_count integer,
  certifications jsonb,
  updated_at timestamptz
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
    seller.seller_id,
    coalesce(nullif(trim(profile.name), ''), 'Freelancer'),
    profile.email,
    seller.verified_identity,
    seller.verified_skills,
    seller.moderation_status,
    seller.seller_level,
    seller.seller_level_override,
    seller.completed_order_count,
    seller.average_rating,
    seller.cancellation_count,
    seller.certifications,
    seller.updated_at
  from public.marketplace_seller_profiles as seller
  join public.profiles as profile on profile.id = seller.seller_id
  where coalesce(trim(p_search), '') = ''
    or seller.seller_id::text ilike '%' || trim(p_search) || '%'
    or profile.name ilike '%' || trim(p_search) || '%'
    or profile.email ilike '%' || trim(p_search) || '%'
  order by seller.updated_at desc, seller.seller_id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_update_marketplace_seller(
  p_seller_id uuid,
  p_verified_identity boolean,
  p_verified_skills boolean,
  p_moderation_status text,
  p_seller_level_override text,
  p_reason text
)
returns public.marketplace_seller_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before public.marketplace_seller_profiles;
  v_after public.marketplace_seller_profiles;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if p_seller_id is null
    or p_verified_identity is null
    or p_verified_skills is null
    or p_moderation_status is null
    or p_moderation_status not in ('active', 'warning', 'suspended')
    or (p_seller_level_override is not null and p_seller_level_override not in ('New Seller', 'Rising Seller', 'Top Rated', 'Expert Seller')) then
    raise exception using errcode = '22023', message = 'Choose valid seller trust settings.';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'Provide an administrator reason between 10 and 2,000 characters.';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_seller_id and role = 'tester'
  ) then
    raise exception using errcode = 'P0002', message = 'Freelancer account not found.';
  end if;

  perform public.refresh_marketplace_seller_profile(p_seller_id);
  select * into v_before
  from public.marketplace_seller_profiles
  where seller_id = p_seller_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Marketplace seller profile not found.';
  end if;

  update public.marketplace_seller_profiles
  set verified_identity = p_verified_identity,
      verified_skills = p_verified_skills,
      moderation_status = p_moderation_status,
      seller_level_override = p_seller_level_override,
      updated_at = clock_timestamp()
  where seller_id = p_seller_id
  returning * into v_after;

  perform public.refresh_marketplace_seller_profile(p_seller_id);
  select * into v_after
  from public.marketplace_seller_profiles
  where seller_id = p_seller_id;

  perform public.record_marketplace_admin_audit(
    'seller_trust_updated',
    'marketplace_seller_profile',
    p_seller_id,
    jsonb_build_object(
      'verified_identity', v_before.verified_identity,
      'verified_skills', v_before.verified_skills,
      'moderation_status', v_before.moderation_status,
      'seller_level_override', v_before.seller_level_override,
      'seller_level', v_before.seller_level
    ),
    jsonb_build_object(
      'verified_identity', v_after.verified_identity,
      'verified_skills', v_after.verified_skills,
      'moderation_status', v_after.moderation_status,
      'seller_level_override', v_after.seller_level_override,
      'seller_level', v_after.seller_level
    ),
    p_reason
  );
  return v_after;
end;
$$;

create or replace function public.marketplace_seller_is_active(p_seller_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1
    from public.marketplace_seller_profiles as seller
    where seller.seller_id = p_seller_id
      and seller.moderation_status = 'suspended'
  );
$$;

create or replace function public.guard_marketplace_order_seller_active()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'awaiting_payment'
    and not public.marketplace_seller_is_active(new.seller_id) then
    raise exception using errcode = '55000', message = 'This freelancer is not accepting new marketplace orders.';
  end if;
  return new;
end;
$$;

drop trigger if exists marketplace_order_seller_active_guard on public.marketplace_orders;
create trigger marketplace_order_seller_active_guard
  before insert on public.marketplace_orders
  for each row execute function public.guard_marketplace_order_seller_active();

drop policy if exists "users browse published freelancer services" on public.freelancer_services;
create policy "users browse published freelancer services"
  on public.freelancer_services
  for select to authenticated
  using (
    (
      status = 'published'
      and public.marketplace_seller_is_active(seller_id)
    )
    or seller_id = auth.uid()
    or public.is_marketplace_super_admin()
  );

drop function if exists public.list_public_freelancer_services();
create function public.list_public_freelancer_services()
returns table (
  id uuid,
  seller_id uuid,
  title text,
  description text,
  category text,
  price_amount numeric,
  currency text,
  delivery_days integer,
  standard_price_amount numeric,
  standard_delivery_days integer,
  standard_description text,
  premium_price_amount numeric,
  premium_delivery_days integer,
  premium_description text,
  image_url text,
  media jsonb,
  created_at timestamptz,
  seller_name text,
  seller_avatar text,
  seller_experience_rating numeric,
  seller_experience_review_count integer,
  seller_tier text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    service.id,
    service.seller_id,
    service.title,
    service.description,
    service.category,
    service.price_amount,
    service.currency,
    service.delivery_days,
    service.standard_price_amount,
    service.standard_delivery_days,
    service.standard_description,
    service.premium_price_amount,
    service.premium_delivery_days,
    service.premium_description,
    service.image_url,
    service.media,
    service.created_at,
    coalesce(
      nullif(pg_catalog.btrim(profile.profile_data -> 'testerProfile' ->> 'name'), ''),
      nullif(pg_catalog.btrim(profile.name), ''),
      'Freelancer'
    ),
    coalesce(
      nullif(pg_catalog.btrim(profile.avatar_url), ''),
      nullif(pg_catalog.btrim(profile.profile_data -> 'testerProfile' ->> 'avatar'), '')
    ),
    experience.experience_rating,
    experience.experience_review_count,
    experience.tier
  from public.freelancer_services as service
  join public.profiles as profile on profile.id = service.seller_id
  left join lateral public.list_public_freelancer_experience(array[profile.id]) as experience on true
  left join public.marketplace_seller_profiles as seller_profile on seller_profile.seller_id = service.seller_id
  where service.status = 'published'
    and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
  order by service.created_at desc
  limit 60;
$$;

revoke all on function public.marketplace_seller_is_active(uuid) from public, anon;
grant execute on function public.marketplace_seller_is_active(uuid) to authenticated;
revoke all on function public.list_public_freelancer_services() from public, anon, authenticated;
grant execute on function public.list_public_freelancer_services() to anon, authenticated;

create or replace function public.list_marketplace_admin_orders(
  p_search text default null,
  p_order_status text default null,
  p_payment_status text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  order_id uuid,
  buyer_id uuid,
  buyer_name text,
  seller_id uuid,
  seller_name text,
  service_title text,
  order_status text,
  package_tier text,
  price_amount numeric,
  quantity integer,
  subtotal_amount numeric,
  currency text,
  payment_status text,
  payment_reference text,
  created_at timestamptz,
  paid_at timestamptz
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
  if p_order_status is not null and p_order_status not in (
    'awaiting_payment', 'paid', 'accepted', 'in_progress', 'delivered',
    'revision_requested', 'completed', 'cancelled', 'disputed', 'refunded'
  ) then
    raise exception using errcode = '22023', message = 'Invalid marketplace order status filter.';
  end if;
  if p_payment_status is not null and p_payment_status not in ('pending', 'initiating', 'paid', 'failed', 'expired', 'refunded') then
    raise exception using errcode = '22023', message = 'Invalid marketplace payment status filter.';
  end if;

  return query
  select
    marketplace_order.id,
    marketplace_order.buyer_id,
    coalesce(nullif(trim(buyer.name), ''), 'Buyer'),
    marketplace_order.seller_id,
    coalesce(nullif(trim(seller.name), ''), 'Freelancer'),
    marketplace_order.service_title,
    marketplace_order.status,
    marketplace_order.package_tier,
    marketplace_order.price_amount,
    marketplace_order.quantity,
    marketplace_order.subtotal_amount,
    marketplace_order.currency,
    payment.status,
    coalesce(payment.mpesa_receipt, payment.provider_external_reference, marketplace_order.payment_reference),
    marketplace_order.created_at,
    marketplace_order.paid_at
  from public.marketplace_orders as marketplace_order
  join public.profiles as buyer on buyer.id = marketplace_order.buyer_id
  join public.profiles as seller on seller.id = marketplace_order.seller_id
  left join public.marketplace_payments as payment on payment.order_id = marketplace_order.id
  where (p_order_status is null or marketplace_order.status = p_order_status)
    and (p_payment_status is null or payment.status = p_payment_status)
    and (
      nullif(trim(coalesce(p_search, '')), '') is null
      or marketplace_order.id::text ilike '%' || trim(p_search) || '%'
      or marketplace_order.service_title ilike '%' || trim(p_search) || '%'
      or buyer.name ilike '%' || trim(p_search) || '%'
      or buyer.email ilike '%' || trim(p_search) || '%'
      or seller.name ilike '%' || trim(p_search) || '%'
      or seller.email ilike '%' || trim(p_search) || '%'
      or marketplace_order.payment_reference ilike '%' || trim(p_search) || '%'
      or payment.provider_external_reference ilike '%' || trim(p_search) || '%'
      or payment.mpesa_receipt ilike '%' || trim(p_search) || '%'
      or payment.phone_number ilike '%' || trim(p_search) || '%'
    )
  order by marketplace_order.created_at desc, marketplace_order.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.list_marketplace_admin_disputes(p_limit integer default 50, p_offset integer default 0)
returns table (
  dispute_id uuid,
  order_id uuid,
  dispute_status text,
  dispute_reason text,
  resolution text,
  opened_at timestamptz,
  resolved_at timestamptz,
  order_status text,
  buyer_name text,
  seller_name text,
  service_title text,
  subtotal_amount numeric,
  currency text,
  refunded_amount numeric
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
    dispute.id,
    marketplace_order.id,
    dispute.status,
    dispute.reason,
    dispute.resolution,
    dispute.created_at,
    dispute.resolved_at,
    marketplace_order.status,
    coalesce(nullif(trim(buyer.name), ''), 'Buyer'),
    coalesce(nullif(trim(seller.name), ''), 'Freelancer'),
    marketplace_order.service_title,
    marketplace_order.subtotal_amount,
    marketplace_order.currency,
    coalesce((
      select sum(refund.amount)
      from public.marketplace_refund_events as refund
      where refund.order_id = marketplace_order.id
        and refund.refund_type in ('full', 'partial')
    ), 0)
  from public.marketplace_disputes as dispute
  join public.marketplace_orders as marketplace_order on marketplace_order.id = dispute.order_id
  join public.profiles as buyer on buyer.id = marketplace_order.buyer_id
  join public.profiles as seller on seller.id = marketplace_order.seller_id
  order by case when dispute.status in ('open', 'under_review') then 0 else 1 end,
    dispute.created_at desc, dispute.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_resolve_marketplace_dispute(
  p_dispute_id uuid,
  p_resolution text,
  p_refund_amount numeric default null
)
returns public.marketplace_disputes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispute public.marketplace_disputes;
  v_resolved public.marketplace_disputes;
  v_order public.marketplace_orders;
  v_order_status text;
  v_previous_refund numeric;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if p_refund_amount is not null and p_refund_amount < 0 then
    raise exception using errcode = '22023', message = 'Refund amount cannot be negative.';
  end if;

  select * into v_dispute
  from public.marketplace_disputes
  where id = p_dispute_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Dispute not found.';
  end if;
  select * into v_order
  from public.marketplace_orders
  where id = v_dispute.order_id
  for update;
  v_order_status := v_order.status;

  if p_refund_amount is not null and p_refund_amount > 0 then
    select coalesce(sum(refund.amount), 0)
    into v_previous_refund
    from public.marketplace_refund_events as refund
    where refund.order_id = v_order.id
      and refund.refund_type in ('full', 'partial');
    if p_refund_amount > v_order.subtotal_amount - v_previous_refund then
      raise exception using errcode = '22003', message = 'Refund exceeds the remaining refundable order amount.';
    end if;
    if not exists (
      select 1 from public.marketplace_payments as payment
      where payment.order_id = v_order.id
    ) then
      raise exception using errcode = '55000', message = 'No marketplace payment exists for this order.';
    end if;
  end if;

  v_resolved := public.resolve_marketplace_dispute(p_dispute_id, p_resolution, p_refund_amount);
  select status into v_order_status
  from public.marketplace_orders
  where id = v_order.id;

  perform public.record_marketplace_admin_audit(
    'marketplace_dispute_resolved',
    'marketplace_dispute',
    v_dispute.id,
    jsonb_build_object('dispute_status', v_dispute.status, 'order_status', v_order.status),
    jsonb_build_object('dispute_status', v_resolved.status, 'order_status', v_order_status, 'refund_amount', p_refund_amount),
    p_resolution
  );
  return v_resolved;
end;
$$;

revoke all on function public.resolve_marketplace_dispute(uuid, text, numeric) from public, anon, authenticated;
revoke all on function public.admin_resolve_marketplace_dispute(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.admin_resolve_marketplace_dispute(uuid, text, numeric) to authenticated;

alter table public.marketplace_delivery_files
  add column if not exists moderation_status text not null default 'active',
  add column if not exists moderated_by uuid references public.profiles(id) on delete set null,
  add column if not exists moderated_at timestamptz,
  add column if not exists moderation_reason text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.marketplace_delivery_files'::regclass
      and conname = 'marketplace_delivery_files_moderation_status_check'
  ) then
    alter table public.marketplace_delivery_files
      add constraint marketplace_delivery_files_moderation_status_check
      check (moderation_status in ('active', 'hidden'));
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.marketplace_delivery_files'::regclass
      and conname = 'marketplace_delivery_files_moderation_reason_check'
  ) then
    alter table public.marketplace_delivery_files
      add constraint marketplace_delivery_files_moderation_reason_check
      check (moderation_reason is null or char_length(trim(moderation_reason)) between 1 and 2000);
  end if;
end;
$$;

drop policy if exists "order participants read delivery files" on public.marketplace_delivery_files;
create policy "order participants read delivery files"
  on public.marketplace_delivery_files for select to authenticated
  using (
    public.is_marketplace_super_admin()
    or (
      moderation_status <> 'hidden'
      and exists (
        select 1
        from public.marketplace_orders as marketplace_order
        where marketplace_order.id = order_id
          and (marketplace_order.buyer_id = auth.uid() or marketplace_order.seller_id = auth.uid())
      )
    )
  );

drop policy if exists "order participants read delivery files storage" on storage.objects;
create policy "order participants read delivery files storage"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'marketplace-order-files'
    and (
      public.is_marketplace_super_admin()
      or exists (
        select 1
        from public.marketplace_delivery_files as delivery_file
        join public.marketplace_orders as marketplace_order on marketplace_order.id = delivery_file.order_id
        where delivery_file.storage_path = name
          and delivery_file.moderation_status <> 'hidden'
          and (marketplace_order.buyer_id = auth.uid() or marketplace_order.seller_id = auth.uid())
      )
    )
  );

create or replace function public.list_marketplace_admin_delivery_files(p_limit integer default 50, p_offset integer default 0)
returns table (
  file_id uuid,
  order_id uuid,
  order_status text,
  service_title text,
  storage_path text,
  file_name text,
  mime_type text,
  file_size bigint,
  uploaded_by uuid,
  uploader_name text,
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
    delivery_file.id,
    delivery_file.order_id,
    marketplace_order.status,
    marketplace_order.service_title,
    delivery_file.storage_path,
    delivery_file.file_name,
    delivery_file.mime_type,
    delivery_file.file_size,
    delivery_file.uploaded_by,
    coalesce(nullif(trim(uploader.name), ''), 'Marketplace participant'),
    delivery_file.created_at
  from public.marketplace_delivery_files as delivery_file
  join public.marketplace_orders as marketplace_order on marketplace_order.id = delivery_file.order_id
  join public.profiles as uploader on uploader.id = delivery_file.uploaded_by
  where delivery_file.moderation_status = 'active'
  order by delivery_file.created_at desc, delivery_file.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_hide_marketplace_delivery_file(p_file_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file public.marketplace_delivery_files;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'Provide an administrator reason between 10 and 2,000 characters.';
  end if;
  select * into v_file
  from public.marketplace_delivery_files
  where id = p_file_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Marketplace delivery file not found.';
  end if;
  if v_file.moderation_status = 'hidden' then
    raise exception using errcode = '55000', message = 'This file is already hidden.';
  end if;

  update public.marketplace_delivery_files
  set moderation_status = 'hidden',
      moderated_by = auth.uid(),
      moderated_at = clock_timestamp(),
      moderation_reason = trim(p_reason)
  where id = p_file_id
  returning * into v_file;

  perform public.record_marketplace_admin_audit(
    'delivery_file_hidden',
    'marketplace_delivery_file',
    v_file.id,
    jsonb_build_object('moderation_status', 'active', 'file_name', v_file.file_name),
    jsonb_build_object('moderation_status', 'hidden', 'file_name', v_file.file_name),
    p_reason
  );
  return v_file.id;
end;
$$;

create or replace function public.get_marketplace_admin_analytics(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception using errcode = '22023', message = 'Choose an analytics window from 1 to 365 days.';
  end if;
  v_days := p_days;

  return jsonb_build_object(
    'window_days', v_days,
    'services', jsonb_build_object(
      'published', (select count(*) from public.freelancer_services where status = 'published'),
      'pending_approval', (select count(*) from public.freelancer_services where moderation_status = 'pending'),
      'open_reports', (select count(*) from public.marketplace_service_reports where status = 'open')
    ),
    'sellers', jsonb_build_object(
      'total', (select count(*) from public.marketplace_seller_profiles),
      'suspended', (select count(*) from public.marketplace_seller_profiles where moderation_status = 'suspended'),
      'verified_identity', (select count(*) from public.marketplace_seller_profiles where verified_identity)
    ),
    'orders', jsonb_build_object(
      'in_window', (select count(*) from public.marketplace_orders where created_at >= now() - make_interval(days => v_days)),
      'open_disputes', (select count(*) from public.marketplace_disputes where status in ('open', 'under_review')),
      'paid_subtotal_by_currency', coalesce((
        select jsonb_agg(jsonb_build_object('currency', sales.currency, 'amount', sales.amount) order by sales.currency)
        from (
          select marketplace_order.currency, sum(marketplace_order.subtotal_amount) as amount
          from public.marketplace_orders as marketplace_order
          where marketplace_order.paid_at >= now() - make_interval(days => v_days)
          group by marketplace_order.currency
        ) as sales
      ), '[]'::jsonb)
    ),
    'discovery', jsonb_build_object(
      'views', (select count(*) from public.marketplace_service_events where event_type = 'view' and created_at >= now() - make_interval(days => v_days)),
      'impressions', (select count(*) from public.marketplace_service_events where event_type = 'impression' and created_at >= now() - make_interval(days => v_days)),
      'saves', (select count(*) from public.marketplace_service_events where event_type = 'save' and created_at >= now() - make_interval(days => v_days)),
      'messages', (select count(*) from public.marketplace_service_events where event_type = 'message' and created_at >= now() - make_interval(days => v_days))
    )
  );
end;
$$;

create or replace function public.admin_set_marketplace_fee_percent(p_fee_percent numeric, p_reason text)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_fee numeric;
  v_new_fee numeric;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if p_fee_percent is null or p_fee_percent < 0 or p_fee_percent > 50 then
    raise exception using errcode = '22023', message = 'Platform fee must be between 0 and 50 percent.';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'Provide an administrator reason between 10 and 2,000 characters.';
  end if;

  select platform_fee_percent into v_previous_fee
  from public.marketplace_settings
  where singleton = true
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Marketplace fee settings were not found.';
  end if;

  v_new_fee := round(p_fee_percent, 2);
  update public.marketplace_settings
  set platform_fee_percent = v_new_fee,
      updated_by = auth.uid(),
      updated_at = clock_timestamp()
  where singleton = true;

  -- Stable audit target ID for the singleton settings row, which has no UUID key.
  perform public.record_marketplace_admin_audit(
    'marketplace_fee_updated',
    'marketplace_settings',
    '00000000-0000-0000-0000-000000000001'::uuid,
    jsonb_build_object('platform_fee_percent', v_previous_fee),
    jsonb_build_object('platform_fee_percent', v_new_fee),
    p_reason
  );
  return v_new_fee;
end;
$$;

revoke update on public.marketplace_settings from authenticated;

revoke all on function public.report_marketplace_service(uuid, text) from public, anon, authenticated;
grant execute on function public.report_marketplace_service(uuid, text) to authenticated;
revoke all on function public.list_marketplace_service_reports(integer, integer) from public, anon, authenticated;
grant execute on function public.list_marketplace_service_reports(integer, integer) to authenticated;
revoke all on function public.admin_moderate_marketplace_service_report(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_moderate_marketplace_service_report(uuid, text, text) to authenticated;
revoke all on function public.list_public_marketplace_categories() from public, anon, authenticated;
grant execute on function public.list_public_marketplace_categories() to anon, authenticated;
revoke all on function public.list_admin_marketplace_categories() from public, anon, authenticated;
grant execute on function public.list_admin_marketplace_categories() to authenticated;
revoke all on function public.admin_upsert_marketplace_category(uuid, text, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_upsert_marketplace_category(uuid, text, boolean, text) to authenticated;
revoke all on function public.list_admin_marketplace_sellers(text, integer, integer) from public, anon, authenticated;
grant execute on function public.list_admin_marketplace_sellers(text, integer, integer) to authenticated;
revoke all on function public.admin_update_marketplace_seller(uuid, boolean, boolean, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_update_marketplace_seller(uuid, boolean, boolean, text, text, text) to authenticated;
revoke all on function public.list_marketplace_admin_orders(text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.list_marketplace_admin_orders(text, text, text, integer, integer) to authenticated;
revoke all on function public.list_marketplace_admin_disputes(integer, integer) from public, anon, authenticated;
grant execute on function public.list_marketplace_admin_disputes(integer, integer) to authenticated;
revoke all on function public.list_marketplace_admin_delivery_files(integer, integer) from public, anon, authenticated;
grant execute on function public.list_marketplace_admin_delivery_files(integer, integer) to authenticated;
revoke all on function public.admin_hide_marketplace_delivery_file(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_hide_marketplace_delivery_file(uuid, text) to authenticated;
revoke all on function public.get_marketplace_admin_analytics(integer) from public, anon, authenticated;
grant execute on function public.get_marketplace_admin_analytics(integer) to authenticated;
revoke all on function public.admin_set_marketplace_fee_percent(numeric, text) from public, anon, authenticated;
grant execute on function public.admin_set_marketplace_fee_percent(numeric, text) to authenticated;

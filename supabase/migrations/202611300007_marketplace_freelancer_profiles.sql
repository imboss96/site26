-- Phase 8: public freelancer trust profiles.

create table if not exists public.marketplace_seller_profiles (
  seller_id uuid primary key references public.profiles(id) on delete cascade,
  public_slug text not null unique,
  headline text not null default '' check (char_length(headline) <= 160),
  biography text not null default '' check (char_length(biography) <= 5000),
  skills text[] not null default '{}',
  languages jsonb not null default '[]'::jsonb,
  portfolio jsonb not null default '[]'::jsonb,
  certifications jsonb not null default '[]'::jsonb,
  availability_status text not null default 'available'
    check (availability_status in ('available', 'limited', 'unavailable')),
  timezone text,
  response_time_minutes integer,
  completed_order_count integer not null default 0 check (completed_order_count >= 0),
  average_rating numeric(3,2),
  cancellation_count integer not null default 0 check (cancellation_count >= 0),
  verified_identity boolean not null default false,
  verified_skills boolean not null default false,
  moderation_status text not null default 'active'
    check (moderation_status in ('active', 'warning', 'suspended')),
  seller_level text not null default 'New Seller'
    check (seller_level in ('New Seller', 'Rising Seller', 'Top Rated', 'Expert Seller')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists marketplace_seller_profiles_level_idx
  on public.marketplace_seller_profiles(seller_level, average_rating desc);

alter table public.marketplace_seller_profiles enable row level security;

revoke all on public.marketplace_seller_profiles from anon, authenticated;
grant select on public.marketplace_seller_profiles to anon, authenticated;

drop policy if exists "public active seller profiles are readable" on public.marketplace_seller_profiles;
create policy "public active seller profiles are readable"
  on public.marketplace_seller_profiles for select
  to anon, authenticated
  using (moderation_status <> 'suspended');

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
begin
  select count(*)::integer into v_completed
  from public.marketplace_orders
  where seller_id=p_seller_id and status='completed';

  select round(avg(r.rating), 2), count(*)::integer
  into v_rating, v_cancellations
  from public.marketplace_reviews r
  where r.seller_id=p_seller_id and r.status='published';

  select count(*)::integer into v_cancellations
  from public.marketplace_orders
  where seller_id=p_seller_id and status='cancelled';

  v_level := 'New Seller';
  if v_completed >= 50 and coalesce(v_rating, 0) >= 4.8 then
    v_level := 'Expert Seller';
  elsif v_completed >= 20 and coalesce(v_rating, 0) >= 4.7 then
    v_level := 'Top Rated';
  elsif v_completed >= 5 then
    v_level := 'Rising Seller';
  end if;

  select coalesce(nullif(btrim(name), ''), 'freelancer') into v_profile_name
  from public.profiles where id=p_seller_id;
  v_slug := lower(regexp_replace(v_profile_name, '[^a-zA-Z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);
  if v_slug='' then v_slug := 'freelancer'; end if;
  v_slug := v_slug || '-' || left(replace(p_seller_id::text, '-', ''), 8);

  insert into public.marketplace_seller_profiles(
    seller_id, public_slug, completed_order_count, average_rating,
    cancellation_count, seller_level
  ) values (
    p_seller_id, v_slug, v_completed, v_rating, v_cancellations, v_level
  )
  on conflict (seller_id) do update set
    completed_order_count=excluded.completed_order_count,
    average_rating=excluded.average_rating,
    cancellation_count=excluded.cancellation_count,
    seller_level=excluded.seller_level,
    updated_at=clock_timestamp()
  returning * into v_profile;
  return v_profile;
end;
$$;

create or replace function public.upsert_marketplace_seller_profile(
  p_headline text default null,
  p_biography text default null,
  p_skills text[] default null,
  p_languages jsonb default null,
  p_portfolio jsonb default null,
  p_certifications jsonb default null,
  p_availability_status text default null,
  p_timezone text default null
)
returns public.marketplace_seller_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.marketplace_seller_profiles;
begin
  if v_user is null then raise exception using errcode='28000', message='Sign in to edit your freelancer profile.'; end if;
  if not exists (select 1 from public.profiles where id=v_user and role='tester') then
    raise exception using errcode='42501', message='Only freelancers can edit marketplace seller profiles.';
  end if;
  if p_headline is not null and char_length(p_headline) > 160 then raise exception using errcode='22023', message='Headline must be 160 characters or fewer.'; end if;
  if p_biography is not null and char_length(p_biography) > 5000 then raise exception using errcode='22023', message='Biography must be 5000 characters or fewer.'; end if;
  if p_availability_status is not null and p_availability_status not in ('available','limited','unavailable') then
    raise exception using errcode='22023', message='Choose a valid availability status.';
  end if;
  if p_languages is not null and jsonb_typeof(p_languages) <> 'array' then raise exception using errcode='22023', message='Languages must be an array.'; end if;
  if p_portfolio is not null and jsonb_typeof(p_portfolio) <> 'array' then raise exception using errcode='22023', message='Portfolio must be an array.'; end if;
  if p_certifications is not null and jsonb_typeof(p_certifications) <> 'array' then raise exception using errcode='22023', message='Certifications must be an array.'; end if;

  perform public.refresh_marketplace_seller_profile(v_user);
  update public.marketplace_seller_profiles
  set headline=coalesce(p_headline, headline),
      biography=coalesce(p_biography, biography),
      skills=coalesce(p_skills, skills),
      languages=coalesce(p_languages, languages),
      portfolio=coalesce(p_portfolio, portfolio),
      certifications=coalesce(p_certifications, certifications),
      availability_status=coalesce(p_availability_status, availability_status),
      timezone=coalesce(p_timezone, timezone),
      updated_at=clock_timestamp()
  where seller_id=v_user
  returning * into v_profile;
  return v_profile;
end;
$$;

create or replace function public.fetch_marketplace_seller_profile(p_seller_id uuid)
returns public.marketplace_seller_profiles
language plpgsql
security definer
set search_path = public
as $$
declare v_profile public.marketplace_seller_profiles;
begin
  perform public.refresh_marketplace_seller_profile(p_seller_id);
  select * into v_profile
  from public.marketplace_seller_profiles
  where seller_id=p_seller_id and moderation_status<> 'suspended';
  return v_profile;
end;
$$;

revoke all on function public.refresh_marketplace_seller_profile(uuid) from public, anon, authenticated;
revoke all on function public.upsert_marketplace_seller_profile(text,text,text[],jsonb,jsonb,jsonb,text,text) from public, anon, authenticated;
grant execute on function public.upsert_marketplace_seller_profile(text,text,text[],jsonb,jsonb,jsonb,text,text) to authenticated;
revoke all on function public.fetch_marketplace_seller_profile(uuid) from public, anon, authenticated;
grant execute on function public.fetch_marketplace_seller_profile(uuid) to anon, authenticated;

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
set search_path=''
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
  join public.profiles as profile on profile.id=service.seller_id
  left join lateral public.list_public_freelancer_experience(array[profile.id]) as experience on true
  where service.status='published'
  order by service.created_at desc
  limit 60;
$$;

revoke all on function public.list_public_freelancer_services() from public, anon, authenticated;
grant execute on function public.list_public_freelancer_services() to anon, authenticated;

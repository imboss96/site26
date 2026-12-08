alter table public.marketplace_seller_profiles
  add column if not exists work_experience jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conrelid = 'public.marketplace_seller_profiles'::regclass
      and conname = 'marketplace_seller_profiles_work_experience_array_check'
  ) then
    alter table public.marketplace_seller_profiles
      add constraint marketplace_seller_profiles_work_experience_array_check
      check (pg_catalog.jsonb_typeof(work_experience) = 'array');
  end if;
end
$$;

create table if not exists public.marketplace_seller_recommendations (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.marketplace_seller_profiles(seller_id) on delete cascade,
  recommender_id uuid not null references public.profiles(id) on delete cascade,
  recommender_title text not null default '' check (char_length(recommender_title) <= 120),
  company text not null default '' check (char_length(company) <= 120),
  relationship text not null check (char_length(relationship) between 2 and 120),
  recommendation_text text not null check (char_length(recommendation_text) between 30 and 2000),
  status text not null default 'pending'
    check (status in ('pending', 'published', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create unique index if not exists marketplace_seller_recommendations_active_pair_idx
  on public.marketplace_seller_recommendations(seller_id, recommender_id)
  where status in ('pending', 'published');

create index if not exists marketplace_seller_recommendations_public_idx
  on public.marketplace_seller_recommendations(seller_id, created_at desc)
  where status = 'published';

alter table public.marketplace_seller_recommendations enable row level security;
revoke all on public.marketplace_seller_recommendations from anon, authenticated;

create or replace function public.upsert_marketplace_seller_work_experience(p_work_experience jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_work_experience jsonb;
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Sign in to edit your work experience.';
  end if;
  if not exists (
    select 1 from public.profiles where id = v_user and role = 'tester'
  ) then
    raise exception using errcode = '42501', message = 'Only freelancers can edit work experience.';
  end if;
  if pg_catalog.jsonb_typeof(p_work_experience) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Work experience must be an array.';
  end if;
  if pg_catalog.jsonb_array_length(p_work_experience) > 20 then
    raise exception using errcode = '22023', message = 'You can add up to 20 work experience entries.';
  end if;
  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_work_experience) as items(item)
    where pg_catalog.jsonb_typeof(item) is distinct from 'object'
      or pg_catalog.char_length(pg_catalog.btrim(coalesce(item ->> 'title', ''))) not between 1 and 120
      or pg_catalog.char_length(pg_catalog.btrim(coalesce(item ->> 'company', ''))) not between 1 and 120
      or pg_catalog.char_length(coalesce(item ->> 'location', '')) > 120
      or pg_catalog.char_length(coalesce(item ->> 'description', '')) > 3000
      or coalesce(item ->> 'start_date', '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
      or pg_catalog.jsonb_typeof(item -> 'is_current') is distinct from 'boolean'
      or (
        coalesce((item ->> 'is_current')::boolean, false) = false
        and coalesce(item ->> 'end_date', '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
      )
      or (
        coalesce((item ->> 'is_current')::boolean, false) = false
        and item ->> 'end_date' < item ->> 'start_date'
      )
  ) then
    raise exception using errcode = '22023', message = 'Check each work entry: add a title, company, valid dates, and keep text within the listed limits.';
  end if;

  perform public.refresh_marketplace_seller_profile(v_user);
  update public.marketplace_seller_profiles
  set work_experience = p_work_experience,
      updated_at = pg_catalog.clock_timestamp()
  where seller_id = v_user
  returning work_experience into v_work_experience;
  return v_work_experience;
end;
$$;

create or replace function public.submit_marketplace_seller_recommendation(
  p_seller_id uuid,
  p_recommender_title text,
  p_company text,
  p_relationship text,
  p_recommendation_text text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recommender_id uuid := auth.uid();
  v_recommendation_id uuid;
  v_relationship text := pg_catalog.btrim(coalesce(p_relationship, ''));
  v_recommendation_text text := pg_catalog.btrim(coalesce(p_recommendation_text, ''));
begin
  if v_recommender_id is null then
    raise exception using errcode = '28000', message = 'Sign in before recommending a freelancer.';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = v_recommender_id and role in ('client', 'tester')
  ) then
    raise exception using errcode = '42501', message = 'Your account cannot submit recommendations.';
  end if;
  if v_recommender_id = p_seller_id then
    raise exception using errcode = '22023', message = 'You cannot recommend your own profile.';
  end if;
  if not exists (
    select 1
    from public.marketplace_seller_profiles as seller_profile
    where seller_profile.seller_id = p_seller_id
      and seller_profile.moderation_status <> 'suspended'
      and exists (
        select 1 from public.freelancer_services as service
        where service.seller_id = p_seller_id and service.status = 'published'
      )
  ) then
    raise exception using errcode = '22023', message = 'This freelancer profile is not available for recommendations.';
  end if;
  if pg_catalog.char_length(v_relationship) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'Describe your working relationship in 2 to 120 characters.';
  end if;
  if pg_catalog.char_length(v_recommendation_text) not between 30 and 2000 then
    raise exception using errcode = '22023', message = 'Recommendations must be between 30 and 2000 characters.';
  end if;
  if pg_catalog.char_length(coalesce(pg_catalog.btrim(p_recommender_title), '')) > 120
    or pg_catalog.char_length(coalesce(pg_catalog.btrim(p_company), '')) > 120 then
    raise exception using errcode = '22023', message = 'Role and company must be 120 characters or fewer.';
  end if;

  insert into public.marketplace_seller_recommendations(
    seller_id, recommender_id, recommender_title, company, relationship, recommendation_text
  ) values (
    p_seller_id,
    v_recommender_id,
    pg_catalog.btrim(coalesce(p_recommender_title, '')),
    pg_catalog.btrim(coalesce(p_company, '')),
    v_relationship,
    v_recommendation_text
  )
  returning id into v_recommendation_id;

  return v_recommendation_id;
exception
  when unique_violation then
    raise exception using errcode = '23505', message = 'You already have a pending or published recommendation for this freelancer.';
end;
$$;

create or replace function public.list_public_marketplace_seller_recommendations(p_seller_id uuid)
returns table (
  id uuid,
  recommender_name text,
  recommender_title text,
  company text,
  relationship text,
  recommendation_text text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    recommendation.id,
    case
      when name_parts.parts is null or pg_catalog.cardinality(name_parts.parts) = 0 then 'Trainluna member'
      when pg_catalog.cardinality(name_parts.parts) = 1 then name_parts.parts[1]
      else name_parts.parts[1] || ' ' || pg_catalog.upper(pg_catalog.left(name_parts.parts[pg_catalog.cardinality(name_parts.parts)], 1)) || '.'
    end,
    recommendation.recommender_title,
    recommendation.company,
    recommendation.relationship,
    recommendation.recommendation_text,
    recommendation.created_at
  from public.marketplace_seller_recommendations as recommendation
  join public.marketplace_seller_profiles as seller_profile
    on seller_profile.seller_id = recommendation.seller_id
  join public.profiles as recommender
    on recommender.id = recommendation.recommender_id
  left join lateral (
    select pg_catalog.regexp_split_to_array(
      coalesce(
        nullif(pg_catalog.btrim(recommender.name), ''),
        nullif(pg_catalog.btrim(recommender.profile_data -> 'testerProfile' ->> 'name'), ''),
        nullif(pg_catalog.btrim(recommender.profile_data -> 'clientProfile' ->> 'name'), ''),
        'Trainluna member'
      ),
      '\s+'
    ) as parts
  ) as name_parts on true
  where recommendation.seller_id = p_seller_id
    and recommendation.status = 'published'
    and seller_profile.moderation_status <> 'suspended'
    and exists (
      select 1 from public.freelancer_services as service
      where service.seller_id = p_seller_id and service.status = 'published'
    )
  order by recommendation.created_at desc;
$$;

create or replace function public.list_my_received_marketplace_seller_recommendations()
returns table (
  id uuid,
  recommender_name text,
  recommender_title text,
  company text,
  relationship text,
  recommendation_text text,
  status text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Sign in to review recommendations.';
  end if;
  if not exists (
    select 1 from public.profiles where id = v_user and role = 'tester'
  ) then
    raise exception using errcode = '42501', message = 'Only freelancers can manage received recommendations.';
  end if;

  return query
  select
    recommendation.id,
    coalesce(
      nullif(pg_catalog.btrim(recommender.name), ''),
      nullif(pg_catalog.btrim(recommender.profile_data -> 'testerProfile' ->> 'name'), ''),
      nullif(pg_catalog.btrim(recommender.profile_data -> 'clientProfile' ->> 'name'), ''),
      'Trainluna member'
    ),
    recommendation.recommender_title,
    recommendation.company,
    recommendation.relationship,
    recommendation.recommendation_text,
    recommendation.status,
    recommendation.created_at
  from public.marketplace_seller_recommendations as recommendation
  join public.profiles as recommender on recommender.id = recommendation.recommender_id
  where recommendation.seller_id = v_user
  order by recommendation.created_at desc;
end;
$$;

create or replace function public.review_marketplace_seller_recommendation(
  p_recommendation_id uuid,
  p_decision text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_status text;
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Sign in to review recommendations.';
  end if;
  if not exists (
    select 1 from public.profiles where id = v_user and role = 'tester'
  ) then
    raise exception using errcode = '42501', message = 'Only freelancers can review received recommendations.';
  end if;
  if p_decision not in ('published', 'rejected') then
    raise exception using errcode = '22023', message = 'Choose whether to publish or decline the recommendation.';
  end if;

  update public.marketplace_seller_recommendations
  set status = p_decision,
      reviewed_at = pg_catalog.clock_timestamp()
  where id = p_recommendation_id
    and seller_id = v_user
    and status = 'pending'
  returning status into v_status;

  if v_status is null then
    raise exception using errcode = 'P0002', message = 'This recommendation is no longer pending or does not belong to your profile.';
  end if;
  return v_status;
end;
$$;

drop function if exists public.get_public_marketplace_seller_profile(text, uuid);

create function public.get_public_marketplace_seller_profile(
  p_slug text default null,
  p_seller_id uuid default null
)
returns table (
  seller_id uuid,
  public_slug text,
  seller_name text,
  seller_avatar text,
  headline text,
  biography text,
  skills text[],
  languages jsonb,
  portfolio jsonb,
  certifications jsonb,
  work_experience jsonb,
  availability_status text,
  timezone text,
  response_time_minutes integer,
  completed_order_count integer,
  seller_level text,
  verified_identity boolean,
  verified_skills boolean,
  country text,
  experience_rating numeric,
  experience_review_count integer,
  seller_tier text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_seller_id uuid := p_seller_id;
begin
  if v_seller_id is null then
    select seller_profile.seller_id into v_seller_id
    from public.marketplace_seller_profiles as seller_profile
    where seller_profile.public_slug = pg_catalog.lower(pg_catalog.btrim(coalesce(p_slug, '')));
  end if;
  if v_seller_id is null then return; end if;

  if not exists (
    select 1 from public.freelancer_services as service
    where service.seller_id = v_seller_id and service.status = 'published'
  ) then
    return;
  end if;

  if not exists (
    select 1 from public.marketplace_seller_profiles as existing
    where existing.seller_id = v_seller_id
  ) then
    perform public.refresh_marketplace_seller_profile(v_seller_id);
  end if;

  return query
  select
    seller_profile.seller_id,
    seller_profile.public_slug,
    coalesce(
      nullif(pg_catalog.btrim(profile.profile_data -> 'testerProfile' ->> 'name'), ''),
      nullif(pg_catalog.btrim(profile.name), ''),
      'Freelancer'
    ),
    coalesce(
      nullif(pg_catalog.btrim(profile.avatar_url), ''),
      nullif(pg_catalog.btrim(profile.profile_data -> 'testerProfile' ->> 'avatar'), '')
    ),
    seller_profile.headline,
    seller_profile.biography,
    seller_profile.skills,
    seller_profile.languages,
    seller_profile.portfolio,
    seller_profile.certifications,
    seller_profile.work_experience,
    seller_profile.availability_status,
    seller_profile.timezone,
    seller_profile.response_time_minutes,
    seller_profile.completed_order_count,
    seller_profile.seller_level,
    seller_profile.verified_identity,
    seller_profile.verified_skills,
    profile.country,
    experience.experience_rating,
    experience.experience_review_count,
    experience.tier
  from public.marketplace_seller_profiles as seller_profile
  join public.profiles as profile on profile.id = seller_profile.seller_id
  left join lateral public.list_public_freelancer_experience(array[profile.id]) as experience on true
  where seller_profile.seller_id = v_seller_id
    and seller_profile.moderation_status <> 'suspended';
end;
$$;

revoke all on function public.upsert_marketplace_seller_work_experience(jsonb) from public, anon, authenticated;
grant execute on function public.upsert_marketplace_seller_work_experience(jsonb) to authenticated;

revoke all on function public.submit_marketplace_seller_recommendation(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_marketplace_seller_recommendation(uuid, text, text, text, text) to authenticated;

revoke all on function public.list_public_marketplace_seller_recommendations(uuid) from public, anon, authenticated;
grant execute on function public.list_public_marketplace_seller_recommendations(uuid) to anon, authenticated;

revoke all on function public.list_my_received_marketplace_seller_recommendations() from public, anon, authenticated;
grant execute on function public.list_my_received_marketplace_seller_recommendations() to authenticated;

revoke all on function public.review_marketplace_seller_recommendation(uuid, text) from public, anon, authenticated;
grant execute on function public.review_marketplace_seller_recommendation(uuid, text) to authenticated;

revoke all on function public.get_public_marketplace_seller_profile(text, uuid) from public, anon, authenticated;
grant execute on function public.get_public_marketplace_seller_profile(text, uuid) to anon, authenticated;

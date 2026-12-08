-- Public freelancer profile pages (logged-out visitors): profile, services, rating breakdown and reviews.
-- Everything here is read-only, limited to sellers with a published service who are not suspended.

create or replace function public.get_public_marketplace_seller_profile(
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
    from public.marketplace_seller_profiles seller_profile
    where seller_profile.public_slug = lower(pg_catalog.btrim(coalesce(p_slug, '')));
  end if;
  if v_seller_id is null then return; end if;

  if not exists (
    select 1 from public.freelancer_services service
    where service.seller_id = v_seller_id and service.status = 'published'
  ) then
    return;
  end if;

  -- Sellers who have never saved a profile get their row (and slug) created on first view.
  if not exists (select 1 from public.marketplace_seller_profiles existing where existing.seller_id = v_seller_id) then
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
  from public.marketplace_seller_profiles seller_profile
  join public.profiles profile on profile.id = seller_profile.seller_id
  left join lateral public.list_public_freelancer_experience(array[profile.id]) experience on true
  where seller_profile.seller_id = v_seller_id
    and seller_profile.moderation_status <> 'suspended';
end;
$$;

create or replace function public.list_public_marketplace_seller_services(p_seller_id uuid)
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
  updated_at timestamptz,
  status text,
  seller_name text,
  seller_avatar text,
  seller_experience_rating numeric,
  seller_experience_review_count integer,
  seller_tier text,
  service_rating numeric,
  service_review_count bigint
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
    service.updated_at,
    service.status,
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
    experience.tier,
    coalesce(round(avg(review.rating), 1), 0),
    count(review.id)
  from public.freelancer_services service
  join public.profiles profile on profile.id = service.seller_id
  left join public.marketplace_seller_profiles seller_profile on seller_profile.seller_id = service.seller_id
  left join public.marketplace_reviews review on review.service_id = service.id and review.status = 'published'
  left join lateral public.list_public_freelancer_experience(array[profile.id]) experience on true
  where service.seller_id = p_seller_id
    and service.status = 'published'
    and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
  group by service.id, profile.id, experience.experience_rating, experience.experience_review_count, experience.tier
  order by service.created_at desc, service.id;
$$;

create or replace function public.get_public_marketplace_seller_rating(p_seller_id uuid)
returns table (
  average_rating numeric,
  review_count bigint,
  one_star bigint,
  two_star bigint,
  three_star bigint,
  four_star bigint,
  five_star bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    round(avg(review.rating), 1),
    count(*),
    count(*) filter (where review.rating = 1),
    count(*) filter (where review.rating = 2),
    count(*) filter (where review.rating = 3),
    count(*) filter (where review.rating = 4),
    count(*) filter (where review.rating = 5)
  from public.marketplace_reviews review
  where review.seller_id = p_seller_id
    and review.status = 'published'
    and not exists (
      select 1 from public.marketplace_seller_profiles seller_profile
      where seller_profile.seller_id = p_seller_id and seller_profile.moderation_status = 'suspended'
    );
$$;

-- Reviewers are shown as "First L." so public pages never expose a full buyer name.
create or replace function public.list_public_marketplace_seller_reviews(
  p_seller_id uuid,
  p_search text default null,
  p_sort text default 'newest',
  p_limit integer default 5,
  p_offset integer default 0
)
returns table (
  id uuid,
  rating integer,
  review_body text,
  created_at timestamptz,
  reviewer_name text,
  reviewer_country text,
  service_id uuid,
  service_title text,
  reply_body text,
  reply_created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 5), 1), 25);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(pg_catalog.btrim(coalesce(p_search, '')), '');
begin
  if p_sort not in ('newest', 'highest', 'lowest') then
    raise exception using errcode = '22023', message = 'Choose a valid review sort order.';
  end if;
  if exists (
    select 1 from public.marketplace_seller_profiles seller_profile
    where seller_profile.seller_id = p_seller_id and seller_profile.moderation_status = 'suspended'
  ) then
    return;
  end if;

  return query
  select
    review.id,
    review.rating::integer,
    review.review_body,
    review.created_at,
    case
      when name_parts.parts is null or cardinality(name_parts.parts) = 0 then 'Client'
      when cardinality(name_parts.parts) = 1 then name_parts.parts[1]
      else name_parts.parts[1] || ' ' || upper(left(name_parts.parts[cardinality(name_parts.parts)], 1)) || '.'
    end,
    nullif(pg_catalog.btrim(reviewer.country), ''),
    review.service_id,
    service.title,
    reply.reply_body,
    reply.created_at,
    count(*) over()
  from public.marketplace_reviews review
  left join public.profiles reviewer on reviewer.id = review.buyer_id
  left join public.freelancer_services service on service.id = review.service_id
  left join public.marketplace_review_replies reply on reply.review_id = review.id
  left join lateral (
    select regexp_split_to_array(nullif(pg_catalog.btrim(reviewer.name), ''), '\s+') as parts
  ) name_parts on true
  where review.seller_id = p_seller_id
    and review.status = 'published'
    and (v_search is null or review.review_body ilike '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%')
  order by
    case when p_sort = 'highest' then review.rating end desc nulls last,
    case when p_sort = 'lowest' then review.rating end asc nulls last,
    review.created_at desc,
    review.id
  offset v_offset
  limit v_limit;
end;
$$;

revoke all on function public.get_public_marketplace_seller_profile(text, uuid) from public;
revoke all on function public.list_public_marketplace_seller_services(uuid) from public;
revoke all on function public.get_public_marketplace_seller_rating(uuid) from public;
revoke all on function public.list_public_marketplace_seller_reviews(uuid, text, text, integer, integer) from public;
grant execute on function public.get_public_marketplace_seller_profile(text, uuid) to anon, authenticated;
grant execute on function public.list_public_marketplace_seller_services(uuid) to anon, authenticated;
grant execute on function public.get_public_marketplace_seller_rating(uuid) to anon, authenticated;
grant execute on function public.list_public_marketplace_seller_reviews(uuid, text, text, integer, integer) to anon, authenticated;

notify pgrst, 'reload schema';

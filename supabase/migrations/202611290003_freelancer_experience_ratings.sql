create or replace function public.list_public_freelancer_experience(p_seller_ids uuid[])
returns table (
  seller_id uuid,
  experience_rating numeric,
  experience_review_count integer,
  tier text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.id,
    case
      when coalesce(profile.profile_data -> 'testerProfile' ->> 'rating', '') ~ '^[0-5](\.[0-9]+)?$'
        and coalesce(profile.profile_data -> 'testerProfile' ->> 'totalReviews', '') ~ '^[0-9]{1,9}$'
      then
        case
          when (profile.profile_data -> 'testerProfile' ->> 'rating')::numeric between 1 and 5
            and (profile.profile_data -> 'testerProfile' ->> 'totalReviews')::integer > 0
          then round((profile.profile_data -> 'testerProfile' ->> 'rating')::numeric, 1)
          else null::numeric
        end
      else null::numeric
    end,
    case
      when coalesce(profile.profile_data -> 'testerProfile' ->> 'totalReviews', '') ~ '^[0-9]{1,9}$'
      then (profile.profile_data -> 'testerProfile' ->> 'totalReviews')::integer
      else 0
    end,
    case
      when profile.profile_data -> 'testerProfile' ->> 'tier' = 'Top Rated' then 'Top Rated'
      else null
    end
  from public.profiles as profile
  where profile.id = any(coalesce(p_seller_ids, array[]::uuid[]))
    and exists (
      select 1
      from public.freelancer_services as service
      where service.seller_id = profile.id
        and service.status = 'published'
    );
$$;

revoke all on function public.list_public_freelancer_experience(uuid[]) from public, anon, authenticated;
grant execute on function public.list_public_freelancer_experience(uuid[]) to anon, authenticated;

drop function if exists public.list_public_freelancer_services();

create function public.list_public_freelancer_services()
returns table (
  id uuid,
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
  where service.status = 'published'
  order by service.created_at desc
  limit 60;
$$;

revoke all on function public.list_public_freelancer_services() from public, anon, authenticated;
grant execute on function public.list_public_freelancer_services() to anon, authenticated;

create index if not exists freelancer_services_public_browse_idx
  on public.freelancer_services(status, category, currency, price_amount, delivery_days, created_at desc);

create index if not exists freelancer_services_search_idx
  on public.freelancer_services using gin (
    to_tsvector(
      'simple'::regconfig,
      coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(category, '')
    )
  );

create index if not exists marketplace_seller_profiles_search_idx
  on public.marketplace_seller_profiles using gin (
    to_tsvector(
      'simple'::regconfig,
      coalesce(headline, '') || ' ' || coalesce(biography, '')
    )
  );

create index if not exists marketplace_reviews_service_rating_idx
  on public.marketplace_reviews(service_id, rating)
  where status = 'published';

create index if not exists profiles_public_name_search_idx
  on public.profiles using gin (
    to_tsvector('simple'::regconfig, coalesce(name, ''))
  );

create index if not exists profiles_marketplace_seller_name_search_idx
  on public.profiles using gin (
    to_tsvector('simple'::regconfig, coalesce(profile_data -> 'testerProfile' ->> 'name', ''))
  );

drop function if exists public.search_public_freelancer_services(
  text, text, text, text, text, numeric, integer, numeric, text, text, text, integer, integer, uuid, boolean, text, text[], text[]
);

create function public.search_public_freelancer_services(
  p_search text default null,
  p_category text default null,
  p_currency text default null,
  p_seller_name text default null,
  p_country text default null,
  p_max_price numeric default null,
  p_max_delivery_days integer default null,
  p_min_rating numeric default null,
  p_seller_level text default null,
  p_availability text default null,
  p_timezone text default null,
  p_page integer default 1,
  p_page_size integer default 24,
  p_service_id uuid default null,
  p_saved_only boolean default false,
  p_sort text default 'relevance',
  p_categories text[] default null,
  p_search_category_aliases text[] default null
)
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
  total_count bigint,
  service_rating numeric,
  service_review_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query tsquery;
  v_page integer := least(greatest(coalesce(p_page, 1), 1), 89000000);
  v_page_size integer := least(greatest(coalesce(p_page_size, 24), 1), 60);
  v_offset integer;
begin
  if p_max_price is not null and p_max_price < 0 then
    raise exception using errcode='22023', message='Maximum price cannot be negative.';
  end if;
  if p_max_delivery_days is not null and p_max_delivery_days < 1 then
    raise exception using errcode='22023', message='Delivery days must be positive.';
  end if;
  if p_min_rating is not null and p_min_rating not between 1 and 5 then
    raise exception using errcode='22023', message='Minimum rating must be between 1 and 5.';
  end if;
  if p_seller_level is not null and p_seller_level not in ('New Seller', 'Rising Seller', 'Top Rated', 'Expert Seller') then
    raise exception using errcode='22023', message='Choose a valid seller level.';
  end if;
  if p_availability is not null and p_availability not in ('available', 'limited', 'unavailable') then
    raise exception using errcode='22023', message='Choose a valid availability status.';
  end if;
  if p_sort not in ('relevance', 'newest', 'price_low', 'price_high', 'delivery', 'rating') then
    raise exception using errcode='22023', message='Choose a valid sort order.';
  end if;
  if p_saved_only and auth.uid() is null then
    raise exception using errcode='28000', message='Sign in to browse saved services.';
  end if;

  v_offset := (v_page - 1) * v_page_size;
  if nullif(btrim(coalesce(p_search, '')), '') is not null then
    v_query := websearch_to_tsquery('simple', btrim(p_search));
    if numnode(v_query) = 0 then v_query := null; end if;
  end if;

  return query
  with service_ratings as (
    select review.service_id, round(avg(review.rating), 1) as rating, count(*) as review_count
    from public.marketplace_reviews review
    where review.status = 'published'
    group by review.service_id
  ),
  matching_services as (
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
      ) as seller_name,
      coalesce(
        nullif(pg_catalog.btrim(profile.avatar_url), ''),
        nullif(pg_catalog.btrim(profile.profile_data -> 'testerProfile' ->> 'avatar'), '')
      ) as seller_avatar,
      experience.experience_rating,
      experience.experience_review_count,
      experience.tier as seller_tier,
      coalesce(service_ratings.rating, 0) as service_rating,
      coalesce(service_ratings.review_count, 0) as service_review_count,
      coalesce(seller_profile.seller_level, 'New Seller') as current_seller_level,
      coalesce(seller_profile.availability_status, 'available') as current_availability,
      seller_profile.timezone as seller_timezone,
      profile.country as seller_country,
      case
        when v_query is null then 0::real
        else ts_rank(
          to_tsvector(
            'simple'::regconfig,
            coalesce(service.title, '') || ' ' ||
            coalesce(service.description, '') || ' ' ||
            coalesce(service.category, '') || ' ' ||
            coalesce(profile.name, '') || ' ' ||
            coalesce(profile.profile_data -> 'testerProfile' ->> 'name', '') || ' ' ||
            coalesce(seller_profile.headline, '') || ' ' ||
            coalesce(seller_profile.biography, '') || ' ' ||
            coalesce(array_to_string(seller_profile.skills, ' '), '')
          ),
          v_query
        )
      end as search_rank
    from public.freelancer_services service
    join public.profiles profile on profile.id = service.seller_id
    left join public.marketplace_seller_profiles seller_profile on seller_profile.seller_id = service.seller_id
    left join service_ratings on service_ratings.service_id = service.id
    left join lateral public.list_public_freelancer_experience(array[profile.id]) experience on true
    where service.status = 'published'
      and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
      and (p_service_id is null or service.id = p_service_id)
      and (not p_saved_only or exists (
        select 1 from public.freelancer_service_favorites favorite
        where favorite.service_id = service.id and favorite.user_id = auth.uid()
      ))
      and (
        (nullif(btrim(coalesce(p_category, '')), '') is null and coalesce(cardinality(p_categories), 0) = 0)
        or service.category = btrim(p_category)
        or service.category = any(p_categories)
      )
      and (nullif(btrim(coalesce(p_currency, '')), '') is null or service.currency = upper(btrim(p_currency)))
      and (
        nullif(btrim(coalesce(p_seller_name, '')), '') is null
        or lower(coalesce(
          nullif(btrim(profile.profile_data -> 'testerProfile' ->> 'name'), ''),
          nullif(btrim(profile.name), ''),
          'Freelancer'
        )) = lower(btrim(p_seller_name))
      )
      and (nullif(btrim(coalesce(p_country, '')), '') is null or lower(profile.country) = lower(btrim(p_country)))
      and (p_max_price is null or service.price_amount <= p_max_price)
      and (p_max_delivery_days is null or service.delivery_days <= p_max_delivery_days)
      and (p_min_rating is null or service_ratings.rating >= p_min_rating)
      and (p_seller_level is null or coalesce(seller_profile.seller_level, 'New Seller') = p_seller_level)
      and (p_availability is null or coalesce(seller_profile.availability_status, 'available') = p_availability)
      and (nullif(btrim(coalesce(p_timezone, '')), '') is null or lower(seller_profile.timezone) = lower(btrim(p_timezone)))
      and (
        v_query is null
        or service.category = any(p_search_category_aliases)
        or to_tsvector(
          'simple'::regconfig,
          coalesce(service.title, '') || ' ' || coalesce(service.description, '') || ' ' || coalesce(service.category, '')
        ) @@ v_query
        or to_tsvector('simple'::regconfig, coalesce(profile.name, '')) @@ v_query
        or to_tsvector('simple'::regconfig, coalesce(profile.profile_data -> 'testerProfile' ->> 'name', '')) @@ v_query
        or to_tsvector(
          'simple'::regconfig,
          coalesce(seller_profile.headline, '') || ' ' ||
          coalesce(seller_profile.biography, '') || ' ' ||
          coalesce(array_to_string(seller_profile.skills, ' '), '')
        ) @@ v_query
      )
  ),
  counted_services as (
    select matching_services.*, count(*) over() as total_count
    from matching_services
  )
  select
    result.id,
    result.seller_id,
    result.title,
    result.description,
    result.category,
    result.price_amount,
    result.currency,
    result.delivery_days,
    result.standard_price_amount,
    result.standard_delivery_days,
    result.standard_description,
    result.premium_price_amount,
    result.premium_delivery_days,
    result.premium_description,
    result.image_url,
    result.media,
    result.created_at,
    result.updated_at,
    result.status,
    result.seller_name,
    result.seller_avatar,
    result.experience_rating,
    result.experience_review_count,
    result.seller_tier,
    result.total_count,
    result.service_rating,
    result.service_review_count
  from counted_services result
  order by
    case when p_sort = 'price_low' then result.price_amount end asc nulls last,
    case when p_sort = 'price_high' then result.price_amount end desc nulls last,
    case when p_sort = 'delivery' then result.delivery_days end asc nulls last,
    case when p_sort = 'rating' then result.service_rating end desc nulls last,
    case when p_sort = 'relevance' and v_query is not null then
      result.search_rank + (0.15 * exp(-greatest(extract(epoch from (now() - result.created_at)) / 86400, 0) / 60))::real
    end desc nulls last,
    result.created_at desc,
    result.id
  offset v_offset
  limit v_page_size;
end;
$$;

revoke all on function public.search_public_freelancer_services(
  text, text, text, text, text, numeric, integer, numeric, text, text, text, integer, integer, uuid, boolean, text, text[], text[]
) from public, anon, authenticated;
grant execute on function public.search_public_freelancer_services(
  text, text, text, text, text, numeric, integer, numeric, text, text, text, integer, integer, uuid, boolean, text, text[], text[]
) to anon, authenticated;

create or replace function public.refresh_marketplace_seller_profile_from_service()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'published'
     and (tg_op <> 'UPDATE' or old.status is distinct from new.status) then
    perform public.refresh_marketplace_seller_profile(new.seller_id);
  end if;
  return null;
end;
$$;

create or replace function public.refresh_marketplace_seller_profile_from_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op <> 'UPDATE' or old.status is distinct from new.status then
    perform public.refresh_marketplace_seller_profile(new.seller_id);
  end if;
  return null;
end;
$$;

create or replace function public.refresh_marketplace_seller_profile_from_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seller_id uuid;
begin
  if tg_op = 'DELETE' then
    v_seller_id := old.seller_id;
  else
    v_seller_id := new.seller_id;
  end if;
  if tg_op <> 'UPDATE' or old.status is distinct from new.status or old.rating is distinct from new.rating then
    perform public.refresh_marketplace_seller_profile(v_seller_id);
  end if;
  return null;
end;
$$;

drop trigger if exists refresh_marketplace_seller_profile_on_service on public.freelancer_services;
create trigger refresh_marketplace_seller_profile_on_service
  after insert or update on public.freelancer_services
  for each row execute function public.refresh_marketplace_seller_profile_from_service();

drop trigger if exists refresh_marketplace_seller_profile_on_order on public.marketplace_orders;
create trigger refresh_marketplace_seller_profile_on_order
  after insert or update on public.marketplace_orders
  for each row execute function public.refresh_marketplace_seller_profile_from_order();

drop trigger if exists refresh_marketplace_seller_profile_on_review on public.marketplace_reviews;
create trigger refresh_marketplace_seller_profile_on_review
  after insert or update or delete on public.marketplace_reviews
  for each row execute function public.refresh_marketplace_seller_profile_from_review();


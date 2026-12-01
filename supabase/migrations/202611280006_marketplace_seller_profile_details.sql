update public.profiles
set
  name = coalesce(
    nullif(pg_catalog.btrim(profile_data -> 'testerProfile' ->> 'name'), ''),
    nullif(pg_catalog.btrim(name), ''),
    ''
  ),
  avatar_url = coalesce(
    nullif(pg_catalog.btrim(avatar_url), ''),
    nullif(pg_catalog.btrim(profile_data -> 'testerProfile' ->> 'avatar'), '')
  )
where profile_data ? 'testerProfile';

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
  image_url text,
  media jsonb,
  created_at timestamptz,
  seller_name text,
  seller_avatar text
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
    )
  from public.freelancer_services as service
  join public.profiles as profile on profile.id = service.seller_id
  where service.status = 'published'
  order by service.created_at desc
  limit 60;
$$;

revoke all on function public.list_public_freelancer_services() from public, anon, authenticated;
grant execute on function public.list_public_freelancer_services() to anon, authenticated;

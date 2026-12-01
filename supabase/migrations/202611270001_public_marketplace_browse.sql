create or replace function public.list_public_freelancer_services()
returns table (
  id uuid,
  title text,
  description text,
  category text,
  price_kes integer,
  delivery_days integer,
  image_url text,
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
    service.price_kes,
    service.delivery_days,
    service.image_url,
    service.created_at,
    coalesce(
      nullif(pg_catalog.btrim(profile.name), ''),
      'Connectfy freelancer'
    ),
    profile.avatar_url
  from public.freelancer_services as service
  join public.profiles as profile on profile.id = service.seller_id
  where service.status = 'published'
  order by service.created_at desc
  limit 60;
$$;

revoke all on function public.list_public_freelancer_services() from public, anon, authenticated;
grant execute on function public.list_public_freelancer_services() to anon, authenticated;

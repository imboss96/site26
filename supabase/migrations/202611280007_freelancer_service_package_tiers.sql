alter table public.freelancer_services
  add column if not exists standard_price_amount numeric(12, 2),
  add column if not exists standard_delivery_days integer,
  add column if not exists standard_description text,
  add column if not exists premium_price_amount numeric(12, 2),
  add column if not exists premium_delivery_days integer,
  add column if not exists premium_description text;

alter table public.freelancer_services
  drop constraint if exists freelancer_services_standard_package_check,
  drop constraint if exists freelancer_services_premium_package_check,
  drop constraint if exists freelancer_services_standard_package_price_check,
  drop constraint if exists freelancer_services_premium_package_price_check,
  add constraint freelancer_services_standard_package_check
    check (
      (standard_price_amount is null and standard_delivery_days is null and standard_description is null)
      or (
        standard_price_amount is not null
        and standard_delivery_days is not null
        and standard_description is not null
        and
        standard_price_amount > 0
        and standard_price_amount <= 1000000
        and standard_delivery_days between 1 and 365
        and char_length(btrim(standard_description)) between 10 and 500
      )
    ),
  add constraint freelancer_services_premium_package_check
    check (
      (premium_price_amount is null and premium_delivery_days is null and premium_description is null)
      or (
        premium_price_amount is not null
        and premium_delivery_days is not null
        and premium_description is not null
        and
        premium_price_amount > 0
        and premium_price_amount <= 1000000
        and premium_delivery_days between 1 and 365
        and char_length(btrim(premium_description)) between 10 and 500
      )
    ),
  add constraint freelancer_services_standard_package_price_check
    check (standard_price_amount is null or standard_price_amount >= price_amount),
  add constraint freelancer_services_premium_package_price_check
    check (premium_price_amount is null or premium_price_amount >= coalesce(standard_price_amount, price_amount));

alter table public.freelancer_service_order_requests
  add column if not exists package_tier text not null default 'basic',
  add column if not exists package_description text not null default '',
  add column if not exists package_delivery_days integer;

alter table public.freelancer_service_order_requests
  drop constraint if exists freelancer_service_order_requests_package_tier_check,
  drop constraint if exists freelancer_service_order_requests_package_description_check,
  drop constraint if exists freelancer_service_order_requests_package_delivery_days_check,
  add constraint freelancer_service_order_requests_package_tier_check
    check (package_tier in ('basic', 'standard', 'premium')),
  add constraint freelancer_service_order_requests_package_description_check
    check (char_length(package_description) <= 5000),
  add constraint freelancer_service_order_requests_package_delivery_days_check
    check (package_delivery_days is null or package_delivery_days between 1 and 365);

drop policy if exists "authenticated users request published freelancer services"
  on public.freelancer_service_order_requests;

create policy "authenticated users request published freelancer services"
  on public.freelancer_service_order_requests
  for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and buyer_id <> seller_id
    and status = 'awaiting_payment'
    and exists (
      select 1
      from public.freelancer_services service
      where service.id = freelancer_service_order_requests.service_id
        and service.seller_id = freelancer_service_order_requests.seller_id
        and service.status = 'published'
        and service.title = freelancer_service_order_requests.service_title
        and service.currency = freelancer_service_order_requests.currency
        and (
          (
            freelancer_service_order_requests.package_tier = 'basic'
            and service.price_amount = freelancer_service_order_requests.price_amount
            and service.delivery_days = freelancer_service_order_requests.package_delivery_days
            and service.description = freelancer_service_order_requests.package_description
          )
          or (
            freelancer_service_order_requests.package_tier = 'standard'
            and service.standard_price_amount = freelancer_service_order_requests.price_amount
            and service.standard_delivery_days = freelancer_service_order_requests.package_delivery_days
            and service.standard_description = freelancer_service_order_requests.package_description
          )
          or (
            freelancer_service_order_requests.package_tier = 'premium'
            and service.premium_price_amount = freelancer_service_order_requests.price_amount
            and service.premium_delivery_days = freelancer_service_order_requests.package_delivery_days
            and service.premium_description = freelancer_service_order_requests.package_description
          )
        )
      )
  );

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
    )
  from public.freelancer_services as service
  join public.profiles as profile on profile.id = service.seller_id
  where service.status = 'published'
  order by service.created_at desc
  limit 60;
$$;

revoke all on function public.list_public_freelancer_services() from public, anon, authenticated;
grant execute on function public.list_public_freelancer_services() to anon, authenticated;

drop policy if exists "clients request published freelancer services"
  on public.freelancer_service_order_requests;
drop policy if exists "authenticated users request published freelancer services"
  on public.freelancer_service_order_requests;

drop function if exists public.list_public_freelancer_services();

alter table public.freelancer_services
  drop constraint if exists freelancer_services_price_kes_check,
  drop constraint if exists freelancer_services_price_amount_check,
  drop constraint if exists freelancer_services_currency_check;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'freelancer_services'
      and column_name = 'price_kes'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'freelancer_services'
      and column_name = 'price_amount'
  ) then
    alter table public.freelancer_services rename column price_kes to price_amount;
  end if;
end $$;

alter table public.freelancer_services
  alter column price_amount type numeric(12, 2) using price_amount::numeric(12, 2),
  add column if not exists currency text not null default 'KES';

alter table public.freelancer_services
  add constraint freelancer_services_price_amount_check
    check (price_amount > 0 and price_amount <= 1000000),
  add constraint freelancer_services_currency_check
    check (currency in (
      'AED', 'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'DKK', 'EGP', 'EUR', 'GBP',
      'GHS', 'HKD', 'IDR', 'INR', 'JPY', 'KES', 'KRW', 'MXN', 'NGN', 'NOK',
      'NZD', 'PHP', 'PKR', 'PLN', 'RWF', 'SAR', 'SEK', 'SGD', 'THB', 'TRY',
      'TZS', 'UGX', 'USD', 'XOF', 'ZAR'
    ));

alter table public.freelancer_service_order_requests
  drop constraint if exists freelancer_service_order_requests_price_kes_check,
  drop constraint if exists freelancer_service_order_requests_price_amount_check,
  drop constraint if exists freelancer_service_order_requests_currency_check,
  drop constraint if exists freelancer_service_order_requests_total_check;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'freelancer_service_order_requests'
      and column_name = 'price_kes'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'freelancer_service_order_requests'
      and column_name = 'price_amount'
  ) then
    alter table public.freelancer_service_order_requests rename column price_kes to price_amount;
  end if;
end $$;

alter table public.freelancer_service_order_requests
  alter column price_amount type numeric(12, 2) using price_amount::numeric(12, 2),
  add column if not exists currency text not null default 'KES';

alter table public.freelancer_service_order_requests
  add constraint freelancer_service_order_requests_price_amount_check
    check (price_amount > 0 and price_amount <= 1000000),
  add constraint freelancer_service_order_requests_currency_check
    check (currency in (
      'AED', 'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'DKK', 'EGP', 'EUR', 'GBP',
      'GHS', 'HKD', 'IDR', 'INR', 'JPY', 'KES', 'KRW', 'MXN', 'NGN', 'NOK',
      'NZD', 'PHP', 'PKR', 'PLN', 'RWF', 'SAR', 'SEK', 'SGD', 'THB', 'TRY',
      'TZS', 'UGX', 'USD', 'XOF', 'ZAR'
    )),
  add constraint freelancer_service_order_requests_total_check
    check (price_amount * quantity <= 1000000);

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
        and service.price_amount = freelancer_service_order_requests.price_amount
        and service.currency = freelancer_service_order_requests.currency
        and service.title = freelancer_service_order_requests.service_title
    )
  );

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
      nullif(pg_catalog.btrim(profile.name), ''),
      'Freelancer'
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

create table public.freelancer_services (
  id uuid primary key default uuid_generate_v4(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 10 and 120),
  description text not null check (char_length(trim(description)) between 30 and 5000),
  category text not null check (char_length(trim(category)) between 2 and 80),
  price_kes integer not null check (price_kes between 1 and 1000000),
  delivery_days integer not null default 3 check (delivery_days between 1 and 365),
  image_url text,
  status text not null default 'published' check (status in ('draft', 'published', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index freelancer_services_published_created_idx
  on public.freelancer_services (created_at desc)
  where status = 'published';
create index freelancer_services_seller_created_idx
  on public.freelancer_services (seller_id, created_at desc);

create table public.freelancer_service_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  service_id uuid not null references public.freelancer_services(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, service_id)
);

create table public.freelancer_service_order_requests (
  id uuid primary key default uuid_generate_v4(),
  service_id uuid references public.freelancer_services(id) on delete set null,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  service_title text not null,
  price_kes integer not null check (price_kes between 1 and 1000000),
  requirements text not null check (char_length(trim(requirements)) between 10 and 3000),
  status text not null default 'awaiting_payment' check (status in ('awaiting_payment', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);

create index freelancer_service_order_requests_buyer_idx
  on public.freelancer_service_order_requests (buyer_id, created_at desc);
create index freelancer_service_order_requests_seller_idx
  on public.freelancer_service_order_requests (seller_id, created_at desc);

create table public.marketplace_settings (
  singleton boolean primary key default true check (singleton),
  platform_fee_percent numeric(5, 2) not null default 0 check (platform_fee_percent between 0 and 50),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.marketplace_settings (singleton)
values (true)
on conflict (singleton) do nothing;

create or replace function public.is_marketplace_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and admin_access_level = 'super_admin'
  );
$$;

revoke all on function public.is_marketplace_super_admin() from public, anon;
grant execute on function public.is_marketplace_super_admin() to authenticated;

alter table public.freelancer_services enable row level security;
alter table public.freelancer_service_favorites enable row level security;
alter table public.freelancer_service_order_requests enable row level security;
alter table public.marketplace_settings enable row level security;

revoke all on public.freelancer_services from anon, authenticated;
grant select, insert, update, delete on public.freelancer_services to authenticated;
revoke all on public.freelancer_service_favorites from anon, authenticated;
grant select, insert, delete on public.freelancer_service_favorites to authenticated;
revoke all on public.freelancer_service_order_requests from anon, authenticated;
grant select, insert on public.freelancer_service_order_requests to authenticated;
revoke all on public.marketplace_settings from anon, authenticated;
grant select, update on public.marketplace_settings to authenticated;

create policy "users browse published freelancer services"
  on public.freelancer_services
  for select to authenticated
  using (status = 'published' or seller_id = auth.uid() or public.is_marketplace_super_admin());

create policy "testers create their own freelancer services"
  on public.freelancer_services
  for insert to authenticated
  with check (
    seller_id = auth.uid()
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'tester')
  );

create policy "sellers manage their own freelancer services"
  on public.freelancer_services
  for update to authenticated
  using (seller_id = auth.uid() or public.is_marketplace_super_admin())
  with check (
    public.is_marketplace_super_admin()
    or (
      seller_id = auth.uid()
      and exists (select 1 from public.profiles where id = auth.uid() and role = 'tester')
    )
  );

create policy "sellers delete their own freelancer services"
  on public.freelancer_services
  for delete to authenticated
  using (seller_id = auth.uid() or public.is_marketplace_super_admin());

create policy "users view their own service favorites"
  on public.freelancer_service_favorites
  for select to authenticated
  using (user_id = auth.uid());

create policy "users save their own service favorites"
  on public.freelancer_service_favorites
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.freelancer_services service
      where service.id = service_id
        and service.status = 'published'
        and service.seller_id <> auth.uid()
    )
  );

create policy "users remove their own service favorites"
  on public.freelancer_service_favorites
  for delete to authenticated
  using (user_id = auth.uid());

create policy "participants view service order requests"
  on public.freelancer_service_order_requests
  for select to authenticated
  using (
    buyer_id = auth.uid()
    or seller_id = auth.uid()
    or public.is_marketplace_super_admin()
  );

create policy "clients request published freelancer services"
  on public.freelancer_service_order_requests
  for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and status = 'awaiting_payment'
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'client')
    and exists (
      select 1
      from public.freelancer_services service
      where service.id = freelancer_service_order_requests.service_id
        and service.seller_id = freelancer_service_order_requests.seller_id
        and service.status = 'published'
        and service.price_kes = freelancer_service_order_requests.price_kes
        and service.title = freelancer_service_order_requests.service_title
    )
  );

create policy "users view marketplace fee settings"
  on public.marketplace_settings
  for select to authenticated
  using (true);

create policy "super admins update marketplace fee settings"
  on public.marketplace_settings
  for update to authenticated
  using (public.is_marketplace_super_admin())
  with check (public.is_marketplace_super_admin() and updated_by = auth.uid());

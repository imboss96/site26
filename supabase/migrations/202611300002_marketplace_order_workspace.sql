-- Marketplace order workspace: delivery notes, revisions, and private delivery files.

create table if not exists public.marketplace_order_deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  delivery_note text not null check (char_length(trim(delivery_note)) between 10 and 5000),
  created_at timestamptz not null default now()
);

create index if not exists marketplace_order_deliveries_order_idx
  on public.marketplace_order_deliveries(order_id, created_at desc);

create table if not exists public.marketplace_revision_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  note text not null check (char_length(trim(note)) between 10 and 5000),
  status text not null default 'requested' check (status in ('requested', 'fulfilled', 'cancelled')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists marketplace_revision_requests_order_idx
  on public.marketplace_revision_requests(order_id, created_at desc);

create table if not exists public.marketplace_delivery_files (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.marketplace_order_deliveries(id) on delete cascade,
  order_id uuid not null references public.marketplace_orders(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  storage_path text not null unique,
  file_name text not null check (char_length(trim(file_name)) between 1 and 255),
  mime_type text not null check (char_length(trim(mime_type)) between 1 and 255),
  file_size bigint not null check (file_size > 0 and file_size <= 52428800),
  created_at timestamptz not null default now()
);

create index if not exists marketplace_delivery_files_delivery_idx
  on public.marketplace_delivery_files(delivery_id, created_at);

alter table public.marketplace_order_deliveries enable row level security;
alter table public.marketplace_revision_requests enable row level security;
alter table public.marketplace_delivery_files enable row level security;

drop policy if exists "order participants read deliveries" on public.marketplace_order_deliveries;
create policy "order participants read deliveries"
  on public.marketplace_order_deliveries for select to authenticated
  using (exists (
    select 1 from public.marketplace_orders o
    where o.id = order_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())
  ));

drop policy if exists "order participants read revisions" on public.marketplace_revision_requests;
create policy "order participants read revisions"
  on public.marketplace_revision_requests for select to authenticated
  using (exists (
    select 1 from public.marketplace_orders o
    where o.id = order_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())
  ));

drop policy if exists "order participants read delivery files" on public.marketplace_delivery_files;
create policy "order participants read delivery files"
  on public.marketplace_delivery_files for select to authenticated
  using (exists (
    select 1 from public.marketplace_orders o
    where o.id = order_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())
  ));

drop policy if exists "participants insert delivery files" on public.marketplace_delivery_files;
create policy "participants insert delivery files"
  on public.marketplace_delivery_files for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and exists (
      select 1 from public.marketplace_orders o
      where o.id = order_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())
    )
    and exists (
      select 1 from public.marketplace_order_deliveries d
      where d.id = delivery_id and d.order_id = marketplace_delivery_files.order_id
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'marketplace-order-files',
  'marketplace-order-files',
  false,
  52428800,
  array['application/pdf', 'image/*', 'text/plain', 'application/zip', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "order participants read delivery files storage" on storage.objects;
create policy "order participants read delivery files storage"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'marketplace-order-files'
    and array_length(storage.foldername(name), 1) = 2
    and exists (
      select 1 from public.marketplace_orders o
      where o.id::text = (storage.foldername(name))[1]
        and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())
    )
  );

drop policy if exists "participants upload delivery files" on storage.objects;
create policy "participants upload delivery files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'marketplace-order-files'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.marketplace_orders o
      where o.id::text = (storage.foldername(name))[1]
        and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())
    )
  );

drop policy if exists "participants delete delivery files" on storage.objects;
create policy "participants delete delivery files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'marketplace-order-files'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] = auth.uid()::text
  );

create or replace function public.create_marketplace_delivery(
  p_order_id uuid,
  p_delivery_note text
)
returns public.marketplace_order_deliveries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.marketplace_orders;
  v_delivery public.marketplace_order_deliveries;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if char_length(trim(coalesce(p_delivery_note, ''))) not between 10 and 5000 then
    raise exception 'Delivery note must be between 10 and 5,000 characters';
  end if;

  select * into v_order from public.marketplace_orders where id = p_order_id for update;
  if not found or v_order.seller_id <> v_user_id then raise exception 'Only the seller can deliver this order'; end if;
  if v_order.status not in ('paid', 'accepted', 'in_progress', 'revision_requested') then
    raise exception 'This order is not ready for delivery';
  end if;
  if coalesce(v_order.revisions_used, 0) > coalesce(v_order.revisions_allowed, 0) then
    raise exception 'Revision limit exceeded';
  end if;

  insert into public.marketplace_order_deliveries(order_id, seller_id, delivery_note)
  values (p_order_id, v_user_id, trim(p_delivery_note))
  returning * into v_delivery;

  update public.marketplace_revision_requests
    set status = 'fulfilled', resolved_at = now()
    where order_id = p_order_id and status = 'requested';

  if v_order.status = 'paid' then
    perform public.transition_marketplace_order(p_order_id, 'accepted', 'Seller accepted the order');
    perform public.transition_marketplace_order(p_order_id, 'in_progress', 'Seller started work');
  elsif v_order.status = 'accepted' then
    perform public.transition_marketplace_order(p_order_id, 'in_progress', 'Seller started work');
  end if;
  perform public.transition_marketplace_order(p_order_id, 'delivered', 'Seller submitted delivery');
  return v_delivery;
end;
$$;

create or replace function public.request_marketplace_revision(
  p_order_id uuid,
  p_note text
)
returns public.marketplace_revision_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.marketplace_orders;
  v_revision public.marketplace_revision_requests;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if char_length(trim(coalesce(p_note, ''))) not between 10 and 5000 then
    raise exception 'Revision note must be between 10 and 5,000 characters';
  end if;
  select * into v_order from public.marketplace_orders where id = p_order_id for update;
  if not found or v_order.buyer_id <> v_user_id then raise exception 'Only the buyer can request a revision'; end if;
  if v_order.status <> 'delivered' then raise exception 'A revision can only be requested after delivery'; end if;
  if coalesce(v_order.revisions_used, 0) >= coalesce(v_order.revisions_allowed, 0) then
    raise exception 'No revisions remain for this order';
  end if;

  insert into public.marketplace_revision_requests(order_id, buyer_id, note)
  values (p_order_id, v_user_id, trim(p_note))
  returning * into v_revision;
  perform public.transition_marketplace_order(p_order_id, 'revision_requested', 'Buyer requested a revision');
  return v_revision;
end;
$$;

create or replace function public.accept_marketplace_delivery(p_order_id uuid)
returns public.marketplace_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.marketplace_orders;
begin
  select * into v_order from public.marketplace_orders where id = p_order_id for update;
  if not found or v_order.buyer_id <> auth.uid() then raise exception 'Only the buyer can accept this delivery'; end if;
  if v_order.status <> 'delivered' then raise exception 'Only delivered orders can be accepted'; end if;
  perform public.transition_marketplace_order(p_order_id, 'completed', 'Buyer accepted delivery');
  select * into v_order from public.marketplace_orders where id = p_order_id;
  return v_order;
end;
$$;

revoke all on function public.create_marketplace_delivery(uuid, text) from public, anon;
grant execute on function public.create_marketplace_delivery(uuid, text) to authenticated;
revoke all on function public.request_marketplace_revision(uuid, text) from public, anon;
grant execute on function public.request_marketplace_revision(uuid, text) to authenticated;
revoke all on function public.accept_marketplace_delivery(uuid) from public, anon;
grant execute on function public.accept_marketplace_delivery(uuid) to authenticated;

-- Custom offers negotiated in freelancer conversations.

alter table public.marketplace_orders
  add column if not exists custom_offer_id uuid;

create table if not exists public.marketplace_custom_offers (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.freelancer_service_conversations(id) on delete restrict,
  service_id uuid references public.freelancer_services(id) on delete set null,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(trim(title)) between 5 and 120),
  scope text not null check (char_length(trim(scope)) between 10 and 3000),
  price_amount numeric(12,2) not null check (price_amount > 0 and price_amount <= 1000000),
  currency text not null,
  delivery_days integer not null check (delivery_days between 1 and 365),
  revisions_allowed integer not null default 1 check (revisions_allowed between 0 and 10),
  status text not null default 'sent' check (status in ('draft', 'sent', 'accepted', 'rejected', 'changes_requested', 'expired', 'cancelled', 'converted_to_order')),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  converted_order_id uuid unique references public.marketplace_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.marketplace_orders
  drop constraint if exists marketplace_orders_custom_offer_id_key;
alter table public.marketplace_orders
  add constraint marketplace_orders_custom_offer_id_key unique (custom_offer_id);
alter table public.marketplace_orders
  add constraint marketplace_orders_custom_offer_id_fkey foreign key (custom_offer_id) references public.marketplace_custom_offers(id) on delete set null;

create index if not exists marketplace_custom_offers_conversation_idx
  on public.marketplace_custom_offers(conversation_id, created_at desc);
create index if not exists marketplace_custom_offers_buyer_idx
  on public.marketplace_custom_offers(buyer_id, status, created_at desc);
create index if not exists marketplace_custom_offers_seller_idx
  on public.marketplace_custom_offers(seller_id, status, created_at desc);

create table if not exists public.marketplace_custom_offer_events (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.marketplace_custom_offers(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in ('created', 'accepted', 'rejected', 'changes_requested', 'expired', 'cancelled', 'converted_to_order')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.marketplace_custom_offers enable row level security;
alter table public.marketplace_custom_offer_events enable row level security;

drop policy if exists "offer participants read custom offers" on public.marketplace_custom_offers;
create policy "offer participants read custom offers"
  on public.marketplace_custom_offers for select to authenticated
  using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_marketplace_super_admin());

drop policy if exists "offer participants read offer events" on public.marketplace_custom_offer_events;
create policy "offer participants read offer events"
  on public.marketplace_custom_offer_events for select to authenticated
  using (exists (select 1 from public.marketplace_custom_offers o where o.id = offer_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid() or public.is_marketplace_super_admin())));

create or replace function public.create_marketplace_custom_offer(
  p_conversation_id uuid,
  p_title text,
  p_scope text,
  p_price_amount numeric,
  p_currency text,
  p_delivery_days integer,
  p_revisions_allowed integer,
  p_expires_at timestamptz
)
returns public.marketplace_custom_offers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conversation public.freelancer_service_conversations;
  v_offer public.marketplace_custom_offers;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_conversation from public.freelancer_service_conversations where id = p_conversation_id;
  if not found then raise exception 'Conversation not found'; end if;
  if v_conversation.seller_id <> auth.uid() then raise exception 'Only the freelancer can create a custom offer'; end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '30 days' then raise exception 'Offer expiry must be within the next 30 days'; end if;

  insert into public.marketplace_custom_offers(conversation_id, service_id, buyer_id, seller_id, title, scope, price_amount, currency, delivery_days, revisions_allowed, expires_at)
  values (p_conversation_id, v_conversation.service_id, v_conversation.buyer_id, v_conversation.seller_id, trim(p_title), trim(p_scope), p_price_amount, upper(trim(p_currency)), p_delivery_days, p_revisions_allowed, p_expires_at)
  returning * into v_offer;
  insert into public.marketplace_custom_offer_events(offer_id, actor_id, event_type, metadata) values (v_offer.id, auth.uid(), 'created', jsonb_build_object('title', v_offer.title));
  return v_offer;
end;
$$;

create or replace function public.respond_to_marketplace_custom_offer(p_offer_id uuid, p_action text)
returns public.marketplace_custom_offers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer public.marketplace_custom_offers;
  v_order public.marketplace_orders;
  v_fee_percent numeric;
  v_fee numeric;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_offer from public.marketplace_custom_offers where id = p_offer_id for update;
  if not found then raise exception 'Offer not found'; end if;
  if v_offer.status <> 'sent' then raise exception 'This offer is no longer available'; end if;
  if v_offer.expires_at <= now() then update public.marketplace_custom_offers set status = 'expired', updated_at = now() where id = p_offer_id; raise exception 'This offer has expired'; end if;

  if p_action = 'reject' and auth.uid() = v_offer.buyer_id then
    update public.marketplace_custom_offers set status = 'rejected', updated_at = now() where id = p_offer_id returning * into v_offer;
    insert into public.marketplace_custom_offer_events(offer_id, actor_id, event_type) values (p_offer_id, auth.uid(), 'rejected');
    return v_offer;
  end if;
  if p_action = 'request_changes' and auth.uid() = v_offer.buyer_id then
    update public.marketplace_custom_offers set status = 'changes_requested', updated_at = now() where id = p_offer_id returning * into v_offer;
    insert into public.marketplace_custom_offer_events(offer_id, actor_id, event_type) values (p_offer_id, auth.uid(), 'changes_requested');
    return v_offer;
  end if;
  if p_action <> 'accept' or auth.uid() <> v_offer.buyer_id then raise exception 'Only the buyer can accept this offer'; end if;

  select platform_fee_percent into v_fee_percent from public.marketplace_settings where singleton = true;
  v_fee := round(v_offer.price_amount * coalesce(v_fee_percent, 0) / 100, 2);
  insert into public.marketplace_orders(custom_offer_id, service_id, buyer_id, seller_id, service_title, package_tier, package_description, package_delivery_days, price_amount, currency, quantity, subtotal_amount, platform_fee_amount, seller_net_amount, requirements, revisions_allowed, delivery_deadline)
  values (v_offer.id, v_offer.service_id, v_offer.buyer_id, v_offer.seller_id, v_offer.title, 'basic', v_offer.scope, v_offer.delivery_days, v_offer.price_amount, v_offer.currency, 1, v_offer.price_amount, v_fee, v_offer.price_amount - v_fee, v_offer.scope, v_offer.revisions_allowed, now() + make_interval(days => v_offer.delivery_days))
  returning * into v_order;
  update public.marketplace_custom_offers set status = 'converted_to_order', accepted_at = now(), converted_order_id = v_order.id, updated_at = now() where id = p_offer_id returning * into v_offer;
  insert into public.marketplace_custom_offer_events(offer_id, actor_id, event_type, metadata) values (p_offer_id, auth.uid(), 'accepted', jsonb_build_object('order_id', v_order.id));
  insert into public.marketplace_custom_offer_events(offer_id, actor_id, event_type, metadata) values (p_offer_id, auth.uid(), 'converted_to_order', jsonb_build_object('order_id', v_order.id));
  return v_offer;
end;
$$;

revoke all on function public.create_marketplace_custom_offer(uuid, text, text, numeric, text, integer, integer, timestamptz) from public, anon;
grant execute on function public.create_marketplace_custom_offer(uuid, text, text, numeric, text, integer, integer, timestamptz) to authenticated;
revoke all on function public.respond_to_marketplace_custom_offer(uuid, text) from public, anon;
grant execute on function public.respond_to_marketplace_custom_offer(uuid, text) to authenticated;

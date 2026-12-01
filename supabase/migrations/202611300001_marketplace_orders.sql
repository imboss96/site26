create table if not exists public.marketplace_orders (
  id uuid primary key default uuid_generate_v4(),
  service_id uuid references public.freelancer_services(id) on delete set null,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  service_title text not null,
  package_tier text not null check (package_tier in ('basic', 'standard', 'premium')),
  package_description text not null,
  package_delivery_days integer not null check (package_delivery_days between 1 and 365),
  price_amount numeric(12, 2) not null check (price_amount > 0 and price_amount <= 1000000),
  currency text not null,
  quantity integer not null default 1 check (quantity between 1 and 10),
  subtotal_amount numeric(12, 2) not null check (subtotal_amount > 0 and subtotal_amount <= 1000000),
  platform_fee_amount numeric(12, 2) not null default 0 check (platform_fee_amount >= 0),
  seller_net_amount numeric(12, 2) not null check (seller_net_amount >= 0),
  requirements text not null check (char_length(trim(requirements)) between 10 and 3000),
  status text not null default 'awaiting_payment' check (status in (
    'awaiting_payment', 'paid', 'accepted', 'in_progress', 'delivered',
    'revision_requested', 'completed', 'cancelled', 'disputed', 'refunded'
  )),
  revisions_allowed integer not null default 1 check (revisions_allowed between 0 and 10),
  revisions_used integer not null default 0 check (revisions_used between 0 and revisions_allowed),
  delivery_deadline timestamptz not null,
  payment_reference text unique,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  accepted_at timestamptz,
  delivered_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  check (buyer_id <> seller_id),
  check (subtotal_amount = price_amount * quantity),
  check (seller_net_amount + platform_fee_amount = subtotal_amount)
);

create index if not exists marketplace_orders_buyer_created_idx
  on public.marketplace_orders (buyer_id, created_at desc);
create index if not exists marketplace_orders_seller_created_idx
  on public.marketplace_orders (seller_id, created_at desc);
create index if not exists marketplace_orders_status_deadline_idx
  on public.marketplace_orders (status, delivery_deadline);

create table if not exists public.marketplace_order_events (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references public.marketplace_orders(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  from_status text,
  to_status text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists marketplace_order_events_order_created_idx
  on public.marketplace_order_events (order_id, created_at desc);

alter table public.marketplace_orders enable row level security;
alter table public.marketplace_order_events enable row level security;

revoke all on public.marketplace_orders from anon, authenticated;
grant select on public.marketplace_orders to authenticated;
revoke all on public.marketplace_order_events from anon, authenticated;
grant select on public.marketplace_order_events to authenticated;

drop policy if exists "order participants view marketplace orders" on public.marketplace_orders;
create policy "order participants view marketplace orders"
  on public.marketplace_orders
  for select to authenticated
  using (
    buyer_id = auth.uid()
    or seller_id = auth.uid()
    or public.is_marketplace_super_admin()
  );

drop policy if exists "order participants view marketplace events" on public.marketplace_order_events;
create policy "order participants view marketplace events"
  on public.marketplace_order_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.marketplace_orders as marketplace_order
      where marketplace_order.id = marketplace_order_events.order_id
        and (
          marketplace_order.buyer_id = auth.uid()
          or marketplace_order.seller_id = auth.uid()
          or public.is_marketplace_super_admin()
        )
    )
  );

create or replace function public.create_marketplace_order(
  p_service_id uuid,
  p_package_tier text,
  p_quantity integer,
  p_requirements text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer_id uuid := auth.uid();
  v_service public.freelancer_services%rowtype;
  v_price numeric(12, 2);
  v_description text;
  v_delivery_days integer;
  v_subtotal numeric(12, 2);
  v_platform_fee numeric(12, 2);
  v_seller_net numeric(12, 2);
  v_fee_percent numeric(5, 2);
  v_order_id uuid;
begin
  if v_buyer_id is null then
    raise exception using errcode = '28000', message = 'Sign in before placing an order.';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 10 then
    raise exception using errcode = '22023', message = 'Choose a valid order quantity.';
  end if;
  if p_requirements is null or char_length(trim(p_requirements)) not between 10 and 3000 then
    raise exception using errcode = '22023', message = 'Order requirements must be between 10 and 3000 characters.';
  end if;

  select * into v_service
  from public.freelancer_services
  where id = p_service_id and status = 'published';
  if not found then
    raise exception using errcode = 'P0002', message = 'This service is no longer available.';
  end if;
  if v_buyer_id = v_service.seller_id then
    raise exception using errcode = '22023', message = 'You cannot order your own service.';
  end if;

  if p_package_tier = 'basic' then
    v_price := v_service.price_amount;
    v_description := v_service.description;
    v_delivery_days := v_service.delivery_days;
  elsif p_package_tier = 'standard' then
    v_price := v_service.standard_price_amount;
    v_description := v_service.standard_description;
    v_delivery_days := v_service.standard_delivery_days;
  elsif p_package_tier = 'premium' then
    v_price := v_service.premium_price_amount;
    v_description := v_service.premium_description;
    v_delivery_days := v_service.premium_delivery_days;
  else
    raise exception using errcode = '22023', message = 'Choose a valid service package.';
  end if;
  if v_price is null or v_description is null or v_delivery_days is null then
    raise exception using errcode = 'P0002', message = 'That service package is no longer available.';
  end if;

  v_subtotal := round(v_price * p_quantity, 2);
  if v_subtotal > 1000000 then
    raise exception using errcode = '22003', message = 'The order total is above the marketplace limit.';
  end if;
  select coalesce(platform_fee_percent, 0) into v_fee_percent
  from public.marketplace_settings
  where singleton = true;
  v_platform_fee := round(v_subtotal * coalesce(v_fee_percent, 0) / 100, 2);
  v_seller_net := v_subtotal - v_platform_fee;

  insert into public.marketplace_orders (
    service_id, buyer_id, seller_id, service_title, package_tier,
    package_description, package_delivery_days, price_amount, currency,
    quantity, subtotal_amount, platform_fee_amount, seller_net_amount,
    requirements, delivery_deadline
  ) values (
    v_service.id, v_buyer_id, v_service.seller_id, v_service.title, p_package_tier,
    v_description, v_delivery_days, v_price, v_service.currency,
    p_quantity, v_subtotal, v_platform_fee, v_seller_net,
    trim(p_requirements), clock_timestamp() + (v_delivery_days || ' days')::interval
  ) returning id into v_order_id;

  insert into public.marketplace_order_events (order_id, actor_id, event_type, to_status)
  values (v_order_id, v_buyer_id, 'order_created', 'awaiting_payment');
  return v_order_id;
end;
$$;

revoke all on function public.create_marketplace_order(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.create_marketplace_order(uuid, text, integer, text) to authenticated;

create or replace function public.transition_marketplace_order(
  p_order_id uuid,
  p_next_status text,
  p_reason text default null
)
returns public.marketplace_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.marketplace_orders;
  v_previous_status text;
  v_is_admin boolean;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before updating an order.';
  end if;
  select * into v_order from public.marketplace_orders where id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Order not found.';
  end if;
  v_previous_status := v_order.status;
  v_is_admin := public.is_marketplace_super_admin();
  if not v_is_admin and v_user_id not in (v_order.buyer_id, v_order.seller_id) then
    raise exception using errcode = '42501', message = 'You cannot update this order.';
  end if;
  if p_next_status not in ('paid', 'accepted', 'in_progress', 'delivered', 'revision_requested', 'completed', 'cancelled', 'disputed', 'refunded') then
    raise exception using errcode = '22023', message = 'Invalid order status.';
  end if;
  if not (
    (v_order.status = 'awaiting_payment' and p_next_status in ('paid', 'cancelled'))
    or (v_order.status = 'paid' and p_next_status in ('accepted', 'cancelled', 'disputed'))
    or (v_order.status = 'accepted' and p_next_status in ('in_progress', 'cancelled', 'disputed'))
    or (v_order.status = 'in_progress' and p_next_status in ('delivered', 'cancelled', 'disputed'))
    or (v_order.status = 'delivered' and p_next_status in ('revision_requested', 'completed', 'disputed'))
    or (v_order.status = 'revision_requested' and p_next_status in ('in_progress', 'delivered', 'disputed'))
    or (v_order.status = 'disputed' and p_next_status in ('cancelled', 'refunded'))
  ) then
    raise exception using errcode = '55000', message = 'This order cannot move to the requested status.';
  end if;
  if not v_is_admin then
    if p_next_status in ('accepted', 'in_progress', 'delivered') and v_user_id <> v_order.seller_id then
      raise exception using errcode = '42501', message = 'Only the freelancer can advance this order.';
    end if;
    if p_next_status = 'completed' and v_user_id <> v_order.buyer_id then
      raise exception using errcode = '42501', message = 'Only the buyer can accept delivery.';
    end if;
    if p_next_status = 'revision_requested' and v_user_id <> v_order.buyer_id then
      raise exception using errcode = '42501', message = 'Only the buyer can request a revision.';
    end if;
    if p_next_status = 'paid' then
      raise exception using errcode = '42501', message = 'Only a verified payment callback can mark an order as paid.';
    end if;
    if p_next_status = 'disputed' and v_user_id <> v_order.buyer_id then
      raise exception using errcode = '42501', message = 'Only the buyer can open this dispute.';
    end if;
  end if;
  if p_next_status = 'revision_requested' and v_order.revisions_used >= v_order.revisions_allowed then
    raise exception using errcode = '55000', message = 'The included revisions have been used.';
  end if;

  update public.marketplace_orders
  set status = p_next_status,
      revisions_used = revisions_used + case when p_next_status = 'revision_requested' then 1 else 0 end,
      payment_reference = case when p_next_status = 'paid' then coalesce(payment_reference, 'manual-confirmation') else payment_reference end,
      paid_at = case when p_next_status = 'paid' then coalesce(paid_at, clock_timestamp()) else paid_at end,
      accepted_at = case when p_next_status = 'accepted' then coalesce(accepted_at, clock_timestamp()) else accepted_at end,
      delivered_at = case when p_next_status = 'delivered' then clock_timestamp() else delivered_at end,
      completed_at = case when p_next_status = 'completed' then clock_timestamp() else completed_at end,
      cancelled_at = case when p_next_status in ('cancelled', 'refunded') then clock_timestamp() else cancelled_at end,
      cancellation_reason = case when p_next_status in ('cancelled', 'refunded') then nullif(trim(p_reason), '') else cancellation_reason end,
      updated_at = clock_timestamp()
  where id = p_order_id
  returning * into v_order;

  insert into public.marketplace_order_events (order_id, actor_id, event_type, from_status, to_status, metadata)
  values (p_order_id, v_user_id, 'status_changed', v_previous_status, p_next_status, jsonb_build_object('reason', p_reason));
  return v_order;
end;
$$;

revoke all on function public.transition_marketplace_order(uuid, text, text) from public, anon, authenticated;
grant execute on function public.transition_marketplace_order(uuid, text, text) to authenticated;

create table if not exists public.marketplace_payments (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null unique references public.marketplace_orders(id) on delete restrict,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  provider text not null default 'tinypesa' check (provider in ('tinypesa')),
  provider_external_reference text not null unique,
  tinypesa_request_id text unique,
  phone_number text not null,
  amount_kes integer not null check (amount_kes > 0 and amount_kes <= 1000000),
  status text not null default 'pending' check (status in ('pending', 'initiating', 'paid', 'failed', 'expired', 'refunded')),
  mpesa_receipt text,
  failure_reason text,
  callback_payload jsonb,
  checkout_claim_token uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists marketplace_payments_buyer_created_idx
  on public.marketplace_payments (buyer_id, created_at desc);
create index if not exists marketplace_payments_status_idx
  on public.marketplace_payments (status, created_at desc);

create table if not exists public.marketplace_ledger_entries (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references public.marketplace_orders(id) on delete restrict,
  payment_id uuid not null references public.marketplace_payments(id) on delete restrict,
  owner_id uuid references public.profiles(id) on delete restrict,
  entry_type text not null check (entry_type in ('buyer_payment', 'platform_fee', 'seller_pending', 'refund')),
  amount numeric(12, 2) not null check (amount <> 0 or entry_type = 'platform_fee'),
  currency text not null,
  created_at timestamptz not null default now(),
  unique (payment_id, entry_type)
);

create index if not exists marketplace_ledger_entries_owner_created_idx
  on public.marketplace_ledger_entries (owner_id, created_at desc);

alter table public.marketplace_payments enable row level security;
alter table public.marketplace_ledger_entries enable row level security;

revoke all on public.marketplace_payments from anon, authenticated;
grant select on public.marketplace_payments to authenticated;
revoke all on public.marketplace_ledger_entries from anon, authenticated;
grant select on public.marketplace_ledger_entries to authenticated;

drop policy if exists "buyers view their marketplace payments" on public.marketplace_payments;
create policy "buyers view their marketplace payments"
  on public.marketplace_payments
  for select to authenticated
  using (
    buyer_id = auth.uid()
    or public.is_marketplace_super_admin()
  );

drop policy if exists "participants view marketplace ledger entries" on public.marketplace_ledger_entries;
create policy "participants view marketplace ledger entries"
  on public.marketplace_ledger_entries
  for select to authenticated
  using (
    owner_id = auth.uid()
    or public.is_marketplace_super_admin()
  );

create or replace function public.begin_marketplace_payment(
  p_order_id uuid,
  p_buyer_id uuid,
  p_phone_number text
)
returns public.marketplace_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.marketplace_orders;
  v_payment public.marketplace_payments;
  v_reference text;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception using errcode = '42501', message = 'Marketplace payment checkouts must be created by the payment backend.';
  end if;
  select * into v_order
  from public.marketplace_orders
  where id = p_order_id and buyer_id = p_buyer_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Marketplace order was not found.';
  end if;
  if v_order.currency <> 'KES' then
    raise exception using errcode = '22023', message = 'Marketplace checkout currently supports KES orders only.';
  end if;
  if v_order.subtotal_amount <> round(v_order.subtotal_amount, 0) then
    raise exception using errcode = '22023', message = 'KES marketplace orders must use whole-shilling amounts.';
  end if;
  if v_order.status <> 'awaiting_payment' then
    select * into v_payment from public.marketplace_payments where order_id = p_order_id;
    if found then return v_payment; end if;
    raise exception using errcode = '55000', message = 'This order is not awaiting payment.';
  end if;
  if p_phone_number is null or p_phone_number !~ '^254[17][0-9]{8}$' then
    raise exception using errcode = '22023', message = 'A valid Kenyan mobile number is required.';
  end if;

  select * into v_payment from public.marketplace_payments where order_id = p_order_id for update;
  if found and v_payment.status in ('pending', 'initiating', 'paid') then
    return v_payment;
  end if;
  v_reference := coalesce(v_payment.provider_external_reference, 'MKT-' || upper(replace(p_order_id::text, '-', '')));

  if found then
    update public.marketplace_payments
    set buyer_id = p_buyer_id,
        phone_number = p_phone_number,
        amount_kes = round(v_order.subtotal_amount)::integer,
        status = 'pending',
        tinypesa_request_id = null,
        checkout_claim_token = null,
        failure_reason = null,
        callback_payload = null,
        updated_at = clock_timestamp()
    where id = v_payment.id
    returning * into v_payment;
  else
    insert into public.marketplace_payments (
      order_id, buyer_id, provider_external_reference, phone_number, amount_kes
    ) values (
      p_order_id, p_buyer_id, v_reference, p_phone_number, round(v_order.subtotal_amount)::integer
    ) returning * into v_payment;
  end if;
  return v_payment;
end;
$$;

revoke all on function public.begin_marketplace_payment(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.begin_marketplace_payment(uuid, uuid, text) to service_role;

create or replace function public.claim_marketplace_payment_stk_request(
  p_payment_id uuid,
  p_claim_token uuid
)
returns public.marketplace_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.marketplace_payments;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception using errcode = '42501', message = 'Marketplace payment requests must be claimed by the payment backend.';
  end if;
  select * into v_payment from public.marketplace_payments where id = p_payment_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Marketplace payment was not found.'; end if;
  if v_payment.status <> 'pending' or v_payment.tinypesa_request_id is not null then return v_payment; end if;
  update public.marketplace_payments
  set status = 'initiating', checkout_claim_token = p_claim_token, updated_at = clock_timestamp()
  where id = p_payment_id and status = 'pending' and tinypesa_request_id is null
  returning * into v_payment;
  return v_payment;
end;
$$;

revoke all on function public.claim_marketplace_payment_stk_request(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_marketplace_payment_stk_request(uuid, uuid) to service_role;

create or replace function public.record_marketplace_payment_result(
  p_tinypesa_id text,
  p_external_reference text,
  p_amount_kes integer,
  p_phone_number text,
  p_receipt text,
  p_callback_payload jsonb
)
returns public.marketplace_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.marketplace_payments;
  v_order public.marketplace_orders;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception using errcode = '42501', message = 'Marketplace payment callbacks must be processed by the payment backend.';
  end if;
  select * into v_payment
  from public.marketplace_payments
  where provider_external_reference = p_external_reference
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'Marketplace payment was not found.'; end if;
  if v_payment.status = 'paid' then return v_payment; end if;
  if v_payment.tinypesa_request_id is not null and v_payment.tinypesa_request_id <> p_tinypesa_id then
    raise exception using errcode = '22023', message = 'TinyPesa request ID does not match the marketplace payment.';
  end if;
  if v_payment.amount_kes <> p_amount_kes or v_payment.phone_number <> p_phone_number then
    update public.marketplace_payments
    set status = 'failed', failure_reason = 'Verified payment details did not match the marketplace checkout.', callback_payload = p_callback_payload, updated_at = clock_timestamp()
    where id = v_payment.id
    returning * into v_payment;
    return v_payment;
  end if;
  select * into v_order from public.marketplace_orders where id = v_payment.order_id for update;
  if v_order.status <> 'awaiting_payment' then return v_payment; end if;

  update public.marketplace_payments
  set status = 'paid',
      tinypesa_request_id = p_tinypesa_id,
      mpesa_receipt = nullif(trim(p_receipt), ''),
      callback_payload = p_callback_payload,
      failure_reason = null,
      paid_at = coalesce(paid_at, clock_timestamp()),
      updated_at = clock_timestamp()
  where id = v_payment.id
  returning * into v_payment;

  update public.marketplace_orders
  set status = 'paid', payment_reference = v_payment.provider_external_reference,
      paid_at = coalesce(paid_at, clock_timestamp()), updated_at = clock_timestamp()
  where id = v_order.id;

  insert into public.marketplace_order_events (order_id, actor_id, event_type, from_status, to_status, metadata)
  values (v_order.id, null, 'payment_confirmed', 'awaiting_payment', 'paid', jsonb_build_object('payment_id', v_payment.id, 'receipt', p_receipt));
  insert into public.marketplace_ledger_entries (order_id, payment_id, owner_id, entry_type, amount, currency)
  values
    (v_order.id, v_payment.id, v_order.buyer_id, 'buyer_payment', v_order.subtotal_amount, v_order.currency),
    (v_order.id, v_payment.id, null, 'platform_fee', v_order.platform_fee_amount, v_order.currency),
    (v_order.id, v_payment.id, v_order.seller_id, 'seller_pending', v_order.seller_net_amount, v_order.currency)
  on conflict (payment_id, entry_type) do nothing;
  return v_payment;
end;
$$;

revoke all on function public.record_marketplace_payment_result(text, text, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_marketplace_payment_result(text, text, integer, text, text, jsonb) to service_role;
